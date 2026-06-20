import { OrderSource, OrderStatus, OrderItemStatus, DeliveryPriority, DeliveryStatus } from './enums';

export interface ClinicData {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductData {
  id: string;
  standardName: string;
  brand: string;
  spec: string;
  category: string;
  unit: string;
  aliases: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryData {
  id: string;
  productId: string;
  quantity: number;
  expectedRestockDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderData {
  id: string;
  clinicId: string;
  orderSource: OrderSource;
  rawRequest: string;
  status: OrderStatus;
  handledBy: string | null;
  customerNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemData {
  id: string;
  orderId: string;
  productId: string | null;
  originalName: string;
  quantity: number;
  unitPrice: number;
  status: OrderItemStatus;
  substituteProductId: string | null;
  substituteNote: string | null;
  splitShipmentDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryData {
  id: string;
  orderId: string;
  priority: DeliveryPriority;
  status: DeliveryStatus;
  driverName: string | null;
  driverPhone: string | null;
  deliveryNote: string | null;
  packedBy: string | null;
  packedAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseData {
  clinics: ClinicData[];
  products: ProductData[];
  inventories: InventoryData[];
  orders: OrderData[];
  orderItems: OrderItemData[];
  deliveries: DeliveryData[];
}

export type ModelName = keyof DatabaseData;
