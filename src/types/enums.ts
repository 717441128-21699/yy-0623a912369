export enum OrderSource {
  WECHAT = 'wechat',
  PHONE = 'phone',
  MINIPROGRAM = 'miniprogram',
}

export enum OrderStatus {
  DRAFT = 'draft',
  CONFIRMED = 'confirmed',
  PARTIAL_STOCK = 'partial_stock',
  OUT_OF_STOCK = 'out_of_stock',
  READY_FOR_DELIVERY = 'ready_for_delivery',
  IN_DELIVERY = 'in_delivery',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

export enum DeliveryPriority {
  URGENT_SURGERY = 'urgent_surgery',
  SAME_DAY = 'same_day',
  NEXT_DELIVERY = 'next_delivery',
  ROUTINE = 'routine',
}

export enum DeliveryStatus {
  PENDING = 'pending',
  PACKING = 'packing',
  DISPATCHED = 'dispatched',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  FAILED = 'failed',
}

export enum OrderItemStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  SUBSTITUTED = 'substituted',
  OUT_OF_STOCK = 'out_of_stock',
  SPLIT_SHIPMENT = 'split_shipment',
}

export const DeliveryPriorityLabels: Record<DeliveryPriority, string> = {
  [DeliveryPriority.URGENT_SURGERY]: '下午手术前必须到',
  [DeliveryPriority.SAME_DAY]: '今日送达',
  [DeliveryPriority.NEXT_DELIVERY]: '可随下次常规配送',
  [DeliveryPriority.ROUTINE]: '常规配送',
};

export const OrderSourceLabels: Record<OrderSource, string> = {
  [OrderSource.WECHAT]: '微信',
  [OrderSource.PHONE]: '电话',
  [OrderSource.MINIPROGRAM]: '小程序',
};
