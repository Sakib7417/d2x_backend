import { Request, Response, NextFunction } from 'express';
import { p2pService } from '../service/p2p.service';
import {
  P2PTransferInput,
  P2PTransfersQuery,
} from '../validator/p2p.validator';

export class P2PController {
  /**
   * Look up a recipient by email or referral code before sending.
   */
  async lookup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const identifier = (req.query as any).identifier as string;
      const result = await p2pService.lookup(identifier);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Transfer funds to another user.
   */
  async transfer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = (req as any).user.userId;
      const data: P2PTransferInput = req.body;
      const result = await p2pService.transfer(userId, data);

      res.status(200).json({
        success: true,
        message: 'P2P transfer completed successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * List sent + received P2P transfers for the current user.
   */
  async listTransfers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = (req as any).user.userId;
      const query: P2PTransfersQuery = req.query as any;
      const result = await p2pService.listTransfers(userId, query);

      res.status(200).json({
        success: true,
        data: result.items,
        meta: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const p2pController = new P2PController();
