import { Router, Request, Response } from 'express';
import DeliveryHandoverService from '../services/DeliveryHandoverService';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.get(
  '/list',
  asyncHandler(async (req: Request, res: Response) => {
    const status = req.query.status as any;
    const result = await DeliveryHandoverService.getDeliveryList(status);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.get(
  '/ready',
  asyncHandler(async (_req: Request, res: Response) => {
    const result = await DeliveryHandoverService.getOrdersReadyForDelivery();
    res.json({
      success: true,
      data: result,
    });
  })
);

router.get(
  '/packing-list',
  asyncHandler(async (_req: Request, res: Response) => {
    const result = await DeliveryHandoverService.getWarehousePackingList();
    res.json({
      success: true,
      data: result,
    });
  })
);

router.get(
  '/:orderId',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await DeliveryHandoverService.getDeliveryHandover(req.params.orderId);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/priority',
  asyncHandler(async (req: Request, res: Response) => {
    const { orderId, priority, deliveryNote } = req.body;
    const result = await DeliveryHandoverService.setDeliveryPriority(orderId, priority, deliveryNote);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    const { orderId, status, packedBy, driverName, driverPhone, deliveryNote } = req.body;
    const result = await DeliveryHandoverService.updateDeliveryStatus(orderId, status, {
      packedBy,
      driverName,
      driverPhone,
      deliveryNote,
    });
    res.json({
      success: true,
      data: result,
    });
  })
);

export default router;
