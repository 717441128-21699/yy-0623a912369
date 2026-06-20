import { Router, Request, Response } from 'express';
import { Order, Clinic, OrderItem, Product, Delivery } from '../models';
import { asyncHandler } from '../middleware/errorHandler';
import { NotFoundError } from '../utils/errors';
import { generateId } from '../utils/textUtils';
import { OrderSource, OrderStatus, OrderItemStatus, DeliveryStatus } from '../types/enums';

const router = Router();

router.get(
  '/orders',
  asyncHandler(async (req: Request, res: Response) => {
    const { status, source } = req.query;
    let orders = Order.findAll({
      include: [
        { model: 'clinics', as: 'clinic' },
        { model: 'orderItems', as: 'items', include: [{ model: 'products', as: 'product' }] },
        { model: 'deliveries', as: 'delivery' },
      ],
      order: [['createdAt', 'DESC']],
    });

    if (status) {
      orders = orders.filter((o: any) => o.status === status);
    }
    if (source) {
      orders = orders.filter((o: any) => o.orderSource === source);
    }

    res.json({
      success: true,
      data: orders,
    });
  })
);

router.get(
  '/orders/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const order = Order.findByPk(req.params.id, {
      include: [
        { model: 'clinics', as: 'clinic' },
        { model: 'orderItems', as: 'items', include: [{ model: 'products', as: 'product' }, { model: 'products', as: 'substituteProduct' }] },
        { model: 'deliveries', as: 'delivery' },
      ],
    });

    if (!order) {
      throw new NotFoundError('订单不存在');
    }

    res.json({
      success: true,
      data: order,
    });
  })
);

router.post(
  '/orders',
  asyncHandler(async (req: Request, res: Response) => {
    const { clinicId, rawRequest, orderSource } = req.body;
    const order = Order.create({
      id: generateId(),
      clinicId,
      rawRequest,
      orderSource: orderSource || OrderSource.WECHAT,
      status: OrderStatus.DRAFT,
      handledBy: null,
      customerNote: null,
    });

    res.json({
      success: true,
      data: order,
    });
  })
);

router.get(
  '/clinics',
  asyncHandler(async (_req: Request, res: Response) => {
    const clinics = Clinic.findAll({
      order: [['name', 'ASC']],
    });

    res.json({
      success: true,
      data: clinics,
    });
  })
);

router.get(
  '/clinics/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const clinic = Clinic.findByPk(req.params.id);
    if (!clinic) {
      throw new NotFoundError('诊所不存在');
    }

    res.json({
      success: true,
      data: clinic,
    });
  })
);

router.get(
  '/products',
  asyncHandler(async (req: Request, res: Response) => {
    const { category, keyword } = req.query;
    let products = Product.findAll({
      order: [['category', 'ASC'], ['standardName', 'ASC']],
    });

    if (category) {
      products = products.filter((p: any) => p.category === category);
    }
    if (keyword) {
      const kw = (keyword as string).toLowerCase();
      products = products.filter((p: any) =>
        p.standardName.toLowerCase().includes(kw) ||
        p.brand.toLowerCase().includes(kw) ||
        p.spec.toLowerCase().includes(kw)
      );
    }

    res.json({
      success: true,
      data: products,
    });
  })
);

export default router;
