import { Router, Request, Response } from 'express';
import OrderOrganizationService from '../services/OrderOrganizationService';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.post(
  '/parse',
  asyncHandler(async (req: Request, res: Response) => {
    const { rawRequest, clinicId, orderId } = req.body;
    const result = await OrderOrganizationService.parseOrderRequest(
      rawRequest,
      clinicId,
      orderId
    );
    res.json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/confirm',
  asyncHandler(async (req: Request, res: Response) => {
    const { orderId, items } = req.body;
    const result = await OrderOrganizationService.confirmOrderItems(orderId, items);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.get(
  '/:orderId',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await OrderOrganizationService.getOrderForOrganization(req.params.orderId);
    res.json({
      success: true,
      data: result,
    });
  })
);

router.get(
  '/products/search',
  asyncHandler(async (req: Request, res: Response) => {
    const keyword = (req.query.keyword as string) || '';
    const result = await OrderOrganizationService.searchProducts(keyword);
    res.json({
      success: true,
      data: result,
    });
  })
);

export default router;
