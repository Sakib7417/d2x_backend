import { z } from 'zod';
import { WalletType } from '@prisma/client';
import { P2P_TRANSFERABLE_WALLETS } from '../constants/p2p.constants';

export const p2pTransferSchema = z.object({
  /** Recipient email or referral code. */
  recipient: z.string().trim().min(1, 'Recipient is required'),
  walletType: z
    .nativeEnum(WalletType)
    .refine(
      (type) => P2P_TRANSFERABLE_WALLETS.includes(type),
      'This wallet type cannot be transferred',
    ),
  amount: z
    .string()
    .refine((val) => parseFloat(val) > 0, 'Amount must be greater than zero'),
});

export const p2pLookupSchema = z.object({
  identifier: z.string().trim().min(1, 'Identifier is required'),
});

export const p2pTransfersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type P2PTransferInput = z.infer<typeof p2pTransferSchema>;
export type P2PLookupInput = z.infer<typeof p2pLookupSchema>;
export type P2PTransfersQuery = z.infer<typeof p2pTransfersQuerySchema>;
