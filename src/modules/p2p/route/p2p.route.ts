import { Router } from 'express';
import { p2pController } from '../controller/p2p.controller';
import { validateQuery, validateRequest } from '../../../middlewares/validation.middleware';
import {
  p2pLookupSchema,
  p2pTransferSchema,
  p2pTransfersQuerySchema,
} from '../validator/p2p.validator';
import { authenticate } from '../../../middlewares/auth.middleware';

const router = Router();

/**
 * @route   GET /api/v1/p2p/lookup?identifier=
 * @desc    Look up a recipient by email or referral code
 * @access  Private
 */
router.get(
  '/lookup',
  authenticate,
  validateQuery(p2pLookupSchema),
  p2pController.lookup.bind(p2pController),
);

/**
 * @route   POST /api/v1/p2p/transfer
 * @desc    Transfer funds to another user's same-type wallet
 * @access  Private
 */
router.post(
  '/transfer',
  authenticate,
  validateRequest(p2pTransferSchema),
  p2pController.transfer.bind(p2pController),
);

/**
 * @route   GET /api/v1/p2p/transfers
 * @desc    List sent and received P2P transfers
 * @access  Private
 */
router.get(
  '/transfers',
  authenticate,
  validateQuery(p2pTransfersQuerySchema),
  p2pController.listTransfers.bind(p2pController),
);

export default router;
