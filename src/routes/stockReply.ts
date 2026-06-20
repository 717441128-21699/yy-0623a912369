import { Router, Request, Response } from 'express';
import StockReplyService from '../services/StockReplyService';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.get(
  '/check/:orderId',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await StockReplyService.checkOrderStock(req.params.orderId);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/handle',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await StockReplyService.handleOutOfStock(req.body);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.get(
  '/reply/:orderId',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await StockReplyService.generateReply(req.params.orderId);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/complete/:orderId',
  asyncHandler(async (req: Request, res: Response) => {
    const { note } = req.body;
    const result = await StockReplyService.markStockHandled(req.params.orderId, note);
    res.json({
      success: true,
      data: result,
    });
  })
);

export default router;
