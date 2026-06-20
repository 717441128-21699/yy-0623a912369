import { Product, Inventory, Order, OrderItem } from '../models';
import { BadRequestError, NotFoundError } from '../utils/errors';
import { generateId, splitOrderItems, extractQuantity, normalizeText, calculateSimilarity } from '../utils/textUtils';
import { OrderItemStatus, OrderStatus, OrderSource } from '../types/enums';
import { ProductData, InventoryData } from '../types/models';

export interface ProductWithInventory extends ProductData {
  inventory?: InventoryData;
}

export interface ParsedItem {
  originalName: string;
  extractedName: string;
  quantity: number;
  bestMatch: ProductWithInventory | null;
  candidateMatches: ProductWithInventory[];
  hasConflictingSpecs: boolean;
}

export interface ParseResult {
  orderId: string;
  rawRequest: string;
  parsedItems: ParsedItem[];
}

class OrderOrganizationService {
  async parseOrderRequest(rawRequest: string, clinicId: string, orderId?: string): Promise<ParseResult> {
    if (!rawRequest || !rawRequest.trim()) {
      throw new BadRequestError('订单请求内容不能为空');
    }

    let order: any;
    if (orderId) {
      order = Order.findByPk(orderId);
      if (!order) {
        throw new NotFoundError('订单不存在');
      }
      Order.update(orderId, { rawRequest });
    } else {
      order = Order.create({
        id: generateId(),
        clinicId,
        rawRequest,
        status: OrderStatus.DRAFT,
        orderSource: OrderSource.WECHAT,
        handledBy: null,
        customerNote: null,
      });
    }

    const itemTexts = splitOrderItems(rawRequest);
    const allProducts = Product.findAll({
      include: [{ model: 'inventories', as: 'inventory' }],
    }) as ProductWithInventory[];

    const parsedItems: ParsedItem[] = [];

    for (const itemText of itemTexts) {
      const { name: extractedName, quantity } = extractQuantity(itemText);
      const { bestMatch, candidates, hasConflictingSpecs } = this.findMatchingProducts(
        extractedName,
        allProducts
      );

      parsedItems.push({
        originalName: itemText,
        extractedName,
        quantity,
        bestMatch,
        candidateMatches: candidates,
        hasConflictingSpecs,
      });
    }

    return {
      orderId: order.id,
      rawRequest,
      parsedItems,
    };
  }

  private findMatchingProducts(
    searchName: string,
    allProducts: ProductWithInventory[]
  ): { bestMatch: ProductWithInventory | null; candidates: ProductWithInventory[]; hasConflictingSpecs: boolean } {
    const normalizedSearch = normalizeText(searchName);
    const scored: { product: ProductWithInventory; score: number }[] = [];

    for (const product of allProducts) {
      let score = calculateSimilarity(searchName, product.standardName);
      score = Math.max(score, calculateSimilarity(searchName, `${product.brand}${product.standardName}`));
      score = Math.max(score, calculateSimilarity(searchName, `${product.standardName}${product.spec}`));
      score = Math.max(score, calculateSimilarity(searchName, `${product.brand}${product.standardName}${product.spec}`));

      if (product.aliases) {
        const aliasList = product.aliases.split(',');
        for (const alias of aliasList) {
          score = Math.max(score, calculateSimilarity(searchName, alias.trim()));
        }
      }

      if (score >= 0.3) {
        scored.push({ product, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      return { bestMatch: null, candidates: [], hasConflictingSpecs: false };
    }

    const topScore = scored[0].score;
    const topCandidates = scored.filter((s) => s.score >= topScore - 0.1).map((s) => s.product);

    let hasConflictingSpecs = false;
    if (topCandidates.length > 1) {
      const first = topCandidates[0];
      const sameNameDifferentSpec = topCandidates.some(
        (p) =>
          p.standardName === first.standardName &&
          (p.spec !== first.spec || p.brand !== first.brand)
      );
      hasConflictingSpecs = sameNameDifferentSpec;
    }

    return {
      bestMatch: scored[0].score >= 0.6 ? scored[0].product : null,
      candidates: topCandidates.slice(0, 5),
      hasConflictingSpecs,
    };
  }

  async confirmOrderItems(
    orderId: string,
    items: Array<{
      orderItemId?: string;
      originalName: string;
      productId: string;
      quantity: number;
    }>
  ): Promise<{ order: any; items: any[] }> {
    const order = Order.findByPk(orderId, {
      include: [{ model: 'orderItems', as: 'items' }],
    });

    if (!order) {
      throw new NotFoundError('订单不存在');
    }

    if (order.items && order.items.length > 0) {
      OrderItem.destroy({ where: (i: any) => i.orderId === orderId });
    }

    const createdItems: any[] = [];

    for (const item of items) {
      const product = Product.findByPk(item.productId);
      if (!product) {
        throw new BadRequestError(`产品不存在: ${item.originalName}`);
      }

      const orderItem = OrderItem.create({
        id: generateId(),
        orderId,
        productId: item.productId,
        originalName: item.originalName,
        quantity: item.quantity,
        status: OrderItemStatus.CONFIRMED,
        unitPrice: 0,
        substituteProductId: null,
        substituteNote: null,
        splitShipmentDate: null,
      });

      createdItems.push(orderItem);
    }

    Order.update(orderId, { status: OrderStatus.CONFIRMED });

    return { order: Order.findByPk(orderId), items: createdItems };
  }

  async getOrderForOrganization(orderId: string): Promise<{
    order: any;
    items: any[];
    parsedResult?: ParseResult;
  }> {
    const order = Order.findByPk(orderId, {
      include: [
        { model: 'orderItems', as: 'items', include: [{ model: 'products', as: 'product' }, { model: 'products', as: 'substituteProduct' }] },
      ],
    });

    if (!order) {
      throw new NotFoundError('订单不存在');
    }

    const result: any = { order, items: order.items || [] };

    if ((!order.items || order.items.length === 0) && order.rawRequest) {
      const allProducts = Product.findAll({
        include: [{ model: 'inventories', as: 'inventory' }],
      }) as ProductWithInventory[];
      const itemTexts = splitOrderItems(order.rawRequest);
      const parsedItems: ParsedItem[] = [];

      for (const itemText of itemTexts) {
        const { name: extractedName, quantity } = extractQuantity(itemText);
        const normalizedSearch = normalizeText(extractedName);
        const scored: { product: ProductWithInventory; score: number }[] = [];

        for (const product of allProducts) {
          let score = calculateSimilarity(extractedName, product.standardName);
          score = Math.max(score, calculateSimilarity(extractedName, `${product.brand}${product.standardName}`));
          score = Math.max(score, calculateSimilarity(extractedName, `${product.standardName}${product.spec}`));
          score = Math.max(score, calculateSimilarity(extractedName, `${product.brand}${product.standardName}${product.spec}`));

          if (product.aliases) {
            for (const alias of product.aliases.split(',')) {
              score = Math.max(score, calculateSimilarity(extractedName, alias.trim()));
            }
          }

          if (score >= 0.3) scored.push({ product, score });
        }

        scored.sort((a, b) => b.score - a.score);
        const topScore = scored[0]?.score || 0;
        const topCandidates = scored.filter((s) => s.score >= topScore - 0.1).map((s) => s.product);
        let hasConflictingSpecs = false;
        if (topCandidates.length > 1) {
          const first = topCandidates[0];
          hasConflictingSpecs = topCandidates.some(
            (p) => p.standardName === first.standardName && (p.spec !== first.spec || p.brand !== first.brand)
          );
        }

        parsedItems.push({
          originalName: itemText,
          extractedName,
          quantity,
          bestMatch: scored[0]?.score >= 0.6 ? scored[0].product : null,
          candidateMatches: topCandidates.slice(0, 5),
          hasConflictingSpecs,
        });
      }

      result.parsedResult = { orderId: order.id, rawRequest: order.rawRequest, parsedItems };
    }

    return result;
  }

  async searchProducts(keyword: string): Promise<ProductWithInventory[]> {
    const normalized = normalizeText(keyword);
    const allProducts = Product.findAll({
      include: [{ model: 'inventories', as: 'inventory' }],
    }) as ProductWithInventory[];

    const scored: { product: ProductWithInventory; score: number }[] = [];
    for (const product of allProducts) {
      let score = calculateSimilarity(keyword, product.standardName);
      score = Math.max(score, calculateSimilarity(keyword, product.brand));
      score = Math.max(score, calculateSimilarity(keyword, product.spec));
      if (product.aliases) {
        for (const alias of product.aliases.split(',')) {
          score = Math.max(score, calculateSimilarity(keyword, alias.trim()));
        }
      }
      if (score >= 0.2) scored.push({ product, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 10).map((s) => s.product);
  }
}

export default new OrderOrganizationService();
