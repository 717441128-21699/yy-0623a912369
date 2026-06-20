export { OrderSource, OrderStatus, DeliveryPriority, DeliveryStatus, OrderItemStatus, DeliveryPriorityLabels, OrderSourceLabels } from '../types/enums';
import { ClinicRepo, ProductRepo, InventoryRepo, OrderRepo, OrderItemRepo, DeliveryRepo } from '../db/database';

export const Clinic = ClinicRepo;
export const Product = ProductRepo;
export const Inventory = InventoryRepo;
export const Order = OrderRepo;
export const OrderItem = OrderItemRepo;
export const Delivery = DeliveryRepo;

export const models = {
  Clinic: ClinicRepo,
  Product: ProductRepo,
  Inventory: InventoryRepo,
  Order: OrderRepo,
  OrderItem: OrderItemRepo,
  Delivery: DeliveryRepo,
};
