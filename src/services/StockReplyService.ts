import { Order, OrderItem, Product, Inventory, Clinic } from '../models';
import { NotFoundError, BadRequestError } from '../utils/errors';
import { OrderStatus, OrderItemStatus, OrderSourceLabels } from '../types/enums';
import { generateId, normalizeText, calculateSimilarity } from '../utils/textUtils';
import { ProductData, InventoryData } from '../types/models';

interface ProductWithInventory extends ProductData {
  inventory?: InventoryData;
}

export interface StockCheckItem {
  orderItemId: string;
  originalName: string;
  product: ProductData;
  requestedQuantity: number;
  availableQuantity: number;
  isOutOfStock: boolean;
  isShortStock: boolean;
  expectedRestockDate: string | null;
  alternatives: AlternativeProduct[];
}

export interface AlternativeProduct {
  product: ProductData;
  availableQuantity: number;
  similarityScore: number;
  sameCategory: boolean;
}

export interface OutOfStockReply {
  greeting: string;
  confirmedItems: Array<{
    name: string;
    spec: string;
    quantity: number;
    status: string;
  }>;
  outOfStockItems: Array<{
    name: string;
    spec: string;
    requestedQuantity: number;
    availableQuantity: number;
    alternatives: Array<{
      name: string;
      brand: string;
      spec: string;
      availableQuantity: number;
    }>;
    restockDate: string | null;
    splitShipmentAvailable: boolean;
  }>;
  splitShipmentSuggestion: string | null;
  closing: string;
  fullText: string;
}

export interface HandleOutOfStockParams {
  orderItemId: string;
  action: 'substitute' | 'split' | 'remove' | 'keep';
  substituteProductId?: string;
  substituteNote?: string;
  splitShipmentDate?: Date;
}

class StockReplyService {
  async checkOrderStock(orderId: string): Promise<{
    order: any;
    clinic: any;
    stockItems: StockCheckItem[];
    hasOutOfStock: boolean;
  }> {
    const order = Order.findByPk(orderId, {
      include: [
        { model: 'clinics', as: 'clinic' },
        {
          model: 'orderItems',
          as: 'items',
          include: [
            { model: 'products', as: 'product', include: [{ model: 'inventories', as: 'inventory' }] },
            { model: 'products', as: 'substituteProduct' },
          ],
        },
      ],
    });

    if (!order) {
      throw new NotFoundError('订单不存在');
    }

    if (!order.items || order.items.length === 0) {
      throw new BadRequestError('该订单尚无确认的订单项');
    }

    const allProducts = Product.findAll({
      include: [{ model: 'inventories', as: 'inventory' }],
    }) as ProductWithInventory[];

    const stockItems: StockCheckItem[] = [];
    let hasOutOfStock = false;

    for (const item of order.items) {
      if (!item.product) continue;

      const inventory = item.product.inventory;
      const available = inventory?.quantity || 0;
      const isOutOfStock = available === 0;
      const isShortStock = !isOutOfStock && available < item.quantity;

      if (isOutOfStock || isShortStock) {
        hasOutOfStock = true;
      }

      const alternatives = this.findAlternativeProducts(item.product, allProducts);

      stockItems.push({
        orderItemId: item.id,
        originalName: item.originalName,
        product: item.product,
        requestedQuantity: item.quantity,
        availableQuantity: available,
        isOutOfStock,
        isShortStock,
        expectedRestockDate: inventory?.expectedRestockDate || null,
        alternatives,
      });
    }

    return {
      order,
      clinic: order.clinic,
      stockItems,
      hasOutOfStock,
    };
  }

  private findAlternativeProducts(
    originalProduct: ProductData,
    allProducts: ProductWithInventory[]
  ): AlternativeProduct[] {
    const alternatives: AlternativeProduct[] = [];

    for (const p of allProducts) {
      if (p.id === originalProduct.id) continue;

      const sameCategory = p.category === originalProduct.category;
      const sameStandardName = p.standardName === originalProduct.standardName;
      const inventoryQty = p.inventory?.quantity || 0;

      if (inventoryQty <= 0 && !sameCategory) continue;

      let score = 0;
      if (sameCategory) score += 0.3;
      if (sameStandardName) score += 0.4;
      score += calculateSimilarity(
        `${originalProduct.standardName} ${originalProduct.spec}`,
        `${p.standardName} ${p.spec}`
      ) * 0.3;

      if (score > 0.2) {
        alternatives.push({
          product: p,
          availableQuantity: inventoryQty,
          similarityScore: score,
          sameCategory,
        });
      }
    }

    alternatives.sort((a, b) => b.similarityScore - a.similarityScore);
    return alternatives.slice(0, 5);
  }

  async handleOutOfStock(params: HandleOutOfStockParams): Promise<any> {
    const orderItem = OrderItem.findByPk(params.orderItemId, {
      include: [{ model: 'products', as: 'product' }, { model: 'products', as: 'substituteProduct' }],
    });

    if (!orderItem) {
      throw new NotFoundError('订单项不存在');
    }

    const updateData: any = {};

    switch (params.action) {
      case 'substitute':
        if (!params.substituteProductId) {
          throw new BadRequestError('替代产品ID不能为空');
        }
        const substituteProduct = Product.findByPk(params.substituteProductId);
        if (!substituteProduct) {
          throw new BadRequestError('替代产品不存在');
        }
        updateData.substituteProductId = params.substituteProductId;
        updateData.substituteNote = params.substituteNote || `已更换为${substituteProduct.brand}品牌`;
        updateData.status = OrderItemStatus.SUBSTITUTED;
        break;

      case 'split':
        updateData.splitShipmentDate = (params.splitShipmentDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)).toISOString();
        updateData.status = OrderItemStatus.SPLIT_SHIPMENT;
        break;

      case 'remove':
        updateData.status = OrderItemStatus.OUT_OF_STOCK;
        updateData.substituteNote = params.substituteNote || '缺货，取消该项';
        break;

      case 'keep':
        updateData.status = OrderItemStatus.OUT_OF_STOCK;
        updateData.substituteNote = params.substituteNote || '缺货，等待补货';
        break;
    }

    OrderItem.update(params.orderItemId, updateData);

    const order = Order.findByPk(orderItem.orderId, {
      include: [{ model: 'orderItems', as: 'items' }],
    });

    if (order && order.items) {
      const allItems = order.items;
      const hasOutOfStock = allItems.some(
        (i: any) => i.status === OrderItemStatus.OUT_OF_STOCK || i.status === OrderItemStatus.SPLIT_SHIPMENT
      );
      const hasSubstituted = allItems.some((i: any) => i.status === OrderItemStatus.SUBSTITUTED);

      if (hasOutOfStock && !hasSubstituted) {
        Order.update(order.id, { status: OrderStatus.OUT_OF_STOCK });
      } else if (hasOutOfStock || hasSubstituted) {
        Order.update(order.id, { status: OrderStatus.PARTIAL_STOCK });
      }
    }

    return OrderItem.findByPk(params.orderItemId, {
      include: [{ model: 'products', as: 'product' }, { model: 'products', as: 'substituteProduct' }],
    });
  }

  async generateReply(orderId: string): Promise<OutOfStockReply> {
    const { order, clinic, stockItems } = await this.checkOrderStock(orderId);

    const sourceLabel = OrderSourceLabels[order.orderSource as keyof typeof OrderSourceLabels] || '其他渠道';
    const greeting = `${clinic.contactPerson}您好，感谢您通过${sourceLabel}发来的订货需求。我们已整理您的订单如下：`;

    const confirmedItems: OutOfStockReply['confirmedItems'] = [];
    const outOfStockItems: OutOfStockReply['outOfStockItems'] = [];
    let hasSplitSuggestion = false;

    for (const item of stockItems) {
      if (!item.isOutOfStock && !item.isShortStock) {
        confirmedItems.push({
          name: item.product.standardName,
          spec: `${item.product.brand} ${item.product.spec}`,
          quantity: item.requestedQuantity,
          status: '已确认',
        });
      } else {
        const alternatives = item.alternatives.map((alt) => ({
          name: alt.product.standardName,
          brand: alt.product.brand,
          spec: alt.product.spec,
          availableQuantity: alt.availableQuantity,
        }));

        let splitAvailable = false;
        if (item.isShortStock) {
          splitAvailable = true;
          hasSplitSuggestion = true;
        } else if (item.expectedRestockDate) {
          splitAvailable = true;
          hasSplitSuggestion = true;
        }

        outOfStockItems.push({
          name: item.product.standardName,
          spec: `${item.product.brand} ${item.product.spec}`,
          requestedQuantity: item.requestedQuantity,
          availableQuantity: item.availableQuantity,
          alternatives,
          restockDate: item.expectedRestockDate
            ? item.expectedRestockDate.split('T')[0]
            : null,
          splitShipmentAvailable: splitAvailable,
        });
      }
    }

    let splitShipmentSuggestion: string | null = null;
    if (hasSplitSuggestion) {
      splitShipmentSuggestion = '对于缺货或库存不足的产品，我们可以先发送现有库存，剩余部分到货后补发，或选择拆分订单分次配送。';
    }

    const closing = '以上方案请您确认，如有其他需求请随时联系我们。祝工作顺利！';

    let fullText = `${greeting}\n\n`;

    if (confirmedItems.length > 0) {
      fullText += '【已确认发货】\n';
      confirmedItems.forEach((item, idx) => {
        fullText += `${idx + 1}. ${item.name}（${item.spec}）× ${item.quantity}\n`;
      });
      fullText += '\n';
    }

    if (outOfStockItems.length > 0) {
      fullText += '【缺货/库存不足说明】\n';
      outOfStockItems.forEach((item, idx) => {
        fullText += `${idx + 1}. ${item.name}（${item.spec}）\n`;
        fullText += `   需求数量：${item.requestedQuantity}，现有库存：${item.availableQuantity}\n`;
        if (item.restockDate) {
          fullText += `   预计补货日期：${item.restockDate}\n`;
        }
        if (item.alternatives.length > 0) {
          fullText += '   可替代产品：\n';
          item.alternatives.forEach((alt) => {
            fullText += `     - ${alt.brand} ${alt.name}（${alt.spec}）库存${alt.availableQuantity}\n`;
          });
        }
        if (item.splitShipmentAvailable) {
          fullText += '   ✓ 支持拆单发货（先发现有，后补缺货）\n';
        }
        fullText += '\n';
      });
    }

    if (splitShipmentSuggestion) {
      fullText += `【配送建议】${splitShipmentSuggestion}\n\n`;
    }

    fullText += closing;

    return {
      greeting,
      confirmedItems,
      outOfStockItems,
      splitShipmentSuggestion,
      closing,
      fullText,
    };
  }

  async markStockHandled(orderId: string, note?: string): Promise<any> {
    const order = Order.findByPk(orderId);
    if (!order) {
      throw new NotFoundError('订单不存在');
    }

    const existingNote = order.customerNote;
    Order.update(orderId, {
      status: OrderStatus.READY_FOR_DELIVERY,
      customerNote: note !== undefined ? note : existingNote,
    });

    return Order.findByPk(orderId);
  }
}

export default new StockReplyService();
