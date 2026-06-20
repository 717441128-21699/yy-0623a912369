import { Order, OrderItem, Product, Delivery, Clinic } from '../models';
import { NotFoundError, BadRequestError } from '../utils/errors';
import { generateId } from '../utils/textUtils';
import {
  DeliveryPriority,
  DeliveryStatus,
  DeliveryPriorityLabels,
  OrderStatus,
  OrderItemStatus,
} from '../types/enums';

export interface DeliveryHandoverData {
  order: any;
  clinic: any;
  delivery: any;
  items: Array<{
    orderItemId: string;
    originalName: string;
    productName: string;
    brand: string;
    spec: string;
    quantity: number;
    status: OrderItemStatus;
    substituteNote: string | null;
    splitShipmentDate: string | null;
  }>;
  priorityLabel: string;
  statusLabel: string;
}

class DeliveryHandoverService {
  async getDeliveryList(status?: DeliveryStatus): Promise<
    Array<{
      order: any;
      clinic: any;
      delivery: any;
      priorityLabel: string;
      itemCount: number;
    }>
  > {
    const where: any = {};
    if (status) {
      where.status = status;
    }

    let deliveries = Delivery.findAll({
      where: (d: any) => !status || d.status === status,
      include: [
        {
          model: 'orders',
          as: 'order',
          include: [
            { model: 'clinics', as: 'clinic' },
            { model: 'orderItems', as: 'items' },
          ],
        },
      ],
      order: [['createdAt', 'ASC']],
    });

    deliveries = deliveries.filter((d: any) => d.order);

    const priorityOrder: Record<string, number> = {
      [DeliveryPriority.URGENT_SURGERY]: 0,
      [DeliveryPriority.SAME_DAY]: 1,
      [DeliveryPriority.NEXT_DELIVERY]: 2,
      [DeliveryPriority.ROUTINE]: 3,
    };

    deliveries.sort((a: any, b: any) => {
      const pa = priorityOrder[a.priority] ?? 99;
      const pb = priorityOrder[b.priority] ?? 99;
      if (pa !== pb) return pa - pb;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    return deliveries.map((d: any) => ({
      order: d.order,
      clinic: d.order.clinic,
      delivery: d,
      priorityLabel: DeliveryPriorityLabels[d.priority as DeliveryPriority] || d.priority,
      itemCount: d.order.items?.length || 0,
    }));
  }

  async getDeliveryHandover(orderId: string): Promise<DeliveryHandoverData> {
    let delivery = Delivery.findOne({
      where: (d: any) => d.orderId === orderId,
      include: [
        {
          model: 'orders',
          as: 'order',
          include: [
            { model: 'clinics', as: 'clinic' },
            {
              model: 'orderItems',
              as: 'items',
              include: [
                { model: 'products', as: 'product' },
                { model: 'products', as: 'substituteProduct' },
              ],
            },
          ],
        },
      ],
    });

    if (!delivery) {
      const order = Order.findByPk(orderId, {
        include: [
          { model: 'clinics', as: 'clinic' },
          {
            model: 'orderItems',
            as: 'items',
            include: [
              { model: 'products', as: 'product' },
              { model: 'products', as: 'substituteProduct' },
            ],
          },
        ],
      });

      if (!order) {
        throw new NotFoundError('订单不存在');
      }

      Delivery.create({
        id: generateId(),
        orderId: order.id,
        priority: DeliveryPriority.ROUTINE,
        status: DeliveryStatus.PENDING,
        driverName: null,
        driverPhone: null,
        deliveryNote: null,
        packedBy: null,
        packedAt: null,
        dispatchedAt: null,
        deliveredAt: null,
      });

      delivery = Delivery.findOne({
        where: (d: any) => d.orderId === orderId,
        include: [
          {
            model: 'orders',
            as: 'order',
            include: [
              { model: 'clinics', as: 'clinic' },
              {
                model: 'orderItems',
                as: 'items',
                include: [
                  { model: 'products', as: 'product' },
                  { model: 'products', as: 'substituteProduct' },
                ],
              },
            ],
          },
        ],
      });
    }

    return this.buildHandoverData(delivery.order, delivery);
  }

  private buildHandoverData(order: any, delivery: any): DeliveryHandoverData {
    const items = (order.items || []).map((item: any) => {
      const product = item.substituteProduct || item.product;
      return {
        orderItemId: item.id,
        originalName: item.originalName,
        productName: product?.standardName || item.originalName,
        brand: product?.brand || '-',
        spec: product?.spec || '-',
        quantity: item.quantity,
        status: item.status as OrderItemStatus,
        substituteNote: item.substituteNote,
        splitShipmentDate: item.splitShipmentDate,
      };
    });

    return {
      order,
      clinic: order.clinic,
      delivery,
      items,
      priorityLabel: DeliveryPriorityLabels[delivery.priority as DeliveryPriority] || delivery.priority,
      statusLabel: this.getStatusLabel(delivery.status as DeliveryStatus),
    };
  }

  private getStatusLabel(status: DeliveryStatus): string {
    const labels: Record<DeliveryStatus, string> = {
      [DeliveryStatus.PENDING]: '待打包',
      [DeliveryStatus.PACKING]: '打包中',
      [DeliveryStatus.DISPATCHED]: '已出库',
      [DeliveryStatus.IN_TRANSIT]: '配送中',
      [DeliveryStatus.DELIVERED]: '已送达',
      [DeliveryStatus.FAILED]: '配送失败',
    };
    return labels[status] || status;
  }

  async setDeliveryPriority(
    orderId: string,
    priority: DeliveryPriority,
    deliveryNote?: string
  ): Promise<any> {
    let delivery = Delivery.findOne({ where: (d: any) => d.orderId === orderId });
    if (!delivery) {
      await this.getDeliveryHandover(orderId);
      delivery = Delivery.findOne({ where: (d: any) => d.orderId === orderId });
    }
    if (!delivery) {
      throw new NotFoundError('该订单尚未创建配送记录');
    }

    const validPriorities = Object.values(DeliveryPriority) as string[];
    if (!validPriorities.includes(priority)) {
      throw new BadRequestError('无效的配送优先级');
    }

    const existingNote = delivery.deliveryNote;
    Delivery.update(delivery.id, {
      priority,
      deliveryNote: deliveryNote !== undefined ? deliveryNote : existingNote,
    });

    return Delivery.findByPk(delivery.id);
  }

  async updateDeliveryStatus(
    orderId: string,
    status: DeliveryStatus,
    options?: {
      packedBy?: string;
      driverName?: string;
      driverPhone?: string;
      deliveryNote?: string;
    }
  ): Promise<{ delivery: any; order: any }> {
    const delivery = Delivery.findOne({
      where: (d: any) => d.orderId === orderId,
      include: [{ model: 'orders', as: 'order' }],
    });

    if (!delivery) {
      throw new NotFoundError('该订单尚未创建配送记录');
    }

    const validStatuses = Object.values(DeliveryStatus) as string[];
    if (!validStatuses.includes(status)) {
      throw new BadRequestError('无效的配送状态');
    }

    const updateData: any = { status };

    if (options) {
      if (options.packedBy !== undefined) updateData.packedBy = options.packedBy;
      if (options.driverName !== undefined) updateData.driverName = options.driverName;
      if (options.driverPhone !== undefined) updateData.driverPhone = options.driverPhone;
      if (options.deliveryNote !== undefined) updateData.deliveryNote = options.deliveryNote;
    }

    if (status === DeliveryStatus.PACKING && !delivery.packedAt) {
      updateData.packedAt = new Date().toISOString();
    }
    if (status === DeliveryStatus.DISPATCHED && !delivery.dispatchedAt) {
      updateData.dispatchedAt = new Date().toISOString();
    }
    if (status === DeliveryStatus.DELIVERED && !delivery.deliveredAt) {
      updateData.deliveredAt = new Date().toISOString();
    }

    Delivery.update(delivery.id, updateData);

    const currentDelivery = Delivery.findByPk(delivery.id, {
      include: [{ model: 'orders', as: 'order' }],
    });

    if (currentDelivery.order) {
      let orderStatus = currentDelivery.order.status;
      if (status === DeliveryStatus.DELIVERED) {
        orderStatus = OrderStatus.DELIVERED;
      } else if (
        status === DeliveryStatus.IN_TRANSIT ||
        status === DeliveryStatus.DISPATCHED
      ) {
        orderStatus = OrderStatus.IN_DELIVERY;
      }
      if (orderStatus !== currentDelivery.order.status) {
        Order.update(currentDelivery.order.id, { status: orderStatus });
      }
    }

    const finalDelivery = Delivery.findByPk(delivery.id, {
      include: [{ model: 'orders', as: 'order' }],
    });

    return { delivery: finalDelivery, order: finalDelivery.order };
  }

  async getOrdersReadyForDelivery(): Promise<
    Array<{
      order: any;
      clinic: any;
      itemCount: number;
      hasSpecialItems: boolean;
    }>
  > {
    const validStatuses = [OrderStatus.READY_FOR_DELIVERY, OrderStatus.PARTIAL_STOCK, OrderStatus.CONFIRMED];
    const orders = Order.findAll({
      where: (o: any) => validStatuses.includes(o.status),
      include: [
        { model: 'clinics', as: 'clinic' },
        { model: 'orderItems', as: 'items' },
        { model: 'deliveries', as: 'delivery' },
      ],
      order: [['createdAt', 'DESC']],
    });

    return orders
      .filter((o: any) => !o.delivery || o.delivery.status === DeliveryStatus.PENDING)
      .map((o: any) => ({
        order: o,
        clinic: o.clinic,
        itemCount: o.items?.length || 0,
        hasSpecialItems: (o.items || []).some(
          (i: any) =>
            i.status === OrderItemStatus.SUBSTITUTED ||
            i.status === OrderItemStatus.SPLIT_SHIPMENT
        ),
      }));
  }

  async getWarehousePackingList(): Promise<
    Array<{
      orderId: string;
      clinicName: string;
      clinicAddress: string;
      clinicPhone: string;
      priority: DeliveryPriority;
      priorityLabel: string;
      deliveryNote: string | null;
      items: Array<{
        productName: string;
        brand: string;
        spec: string;
        quantity: number;
        unit: string;
        isSubstitute: boolean;
        note: string | null;
      }>;
    }>
  > {
    let deliveries = Delivery.findAll({
      where: (d: any) => d.status === DeliveryStatus.PENDING || d.status === DeliveryStatus.PACKING,
      include: [
        {
          model: 'orders',
          as: 'order',
          include: [
            { model: 'clinics', as: 'clinic' },
            {
              model: 'orderItems',
              as: 'items',
              include: [
                { model: 'products', as: 'product' },
                { model: 'products', as: 'substituteProduct' },
              ],
            },
          ],
        },
      ],
      order: [['priority', 'ASC']],
    });

    deliveries = deliveries.filter((d: any) => d.order);

    const priorityOrder: Record<string, number> = {
      [DeliveryPriority.URGENT_SURGERY]: 0,
      [DeliveryPriority.SAME_DAY]: 1,
      [DeliveryPriority.NEXT_DELIVERY]: 2,
      [DeliveryPriority.ROUTINE]: 3,
    };

    deliveries.sort((a: any, b: any) => {
      const pa = priorityOrder[a.priority] ?? 99;
      const pb = priorityOrder[b.priority] ?? 99;
      if (pa !== pb) return pa - pb;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    return deliveries.map((d: any) => {
      const order = d.order;
      const clinic = order.clinic;
      const items = (order.items || [])
        .filter((i: any) => i.status !== OrderItemStatus.OUT_OF_STOCK)
        .map((i: any) => {
          const product = i.substituteProduct || i.product;
          return {
            productName: product?.standardName || i.originalName,
            brand: product?.brand || '-',
            spec: product?.spec || '-',
            quantity: i.quantity,
            unit: product?.unit || '个',
            isSubstitute: i.status === OrderItemStatus.SUBSTITUTED,
            note: i.substituteNote || (i.status === OrderItemStatus.SPLIT_SHIPMENT ? '拆单发货，后补剩余' : null),
          };
        });

      return {
        orderId: order.id,
        clinicName: clinic.name,
        clinicAddress: clinic.address,
        clinicPhone: clinic.phone,
        priority: d.priority,
        priorityLabel: DeliveryPriorityLabels[d.priority as DeliveryPriority] || d.priority,
        deliveryNote: d.deliveryNote,
        items,
      };
    });
  }
}

export default new DeliveryHandoverService();
