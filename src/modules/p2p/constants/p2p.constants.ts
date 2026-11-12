import { WalletType } from '@prisma/client';

export const P2P_ERRORS = {
  RECIPIENT_NOT_FOUND: 'Recipient not found',
  RECIPIENT_INACTIVE: 'Recipient account is not active',
  SELF_TRANSFER: 'Cannot transfer to yourself',
  USER_INACTIVE: 'Your account is not active',
  INSUFFICIENT_BALANCE: 'Insufficient balance',
  INVALID_WALLET_TYPE: 'This wallet type cannot be transferred',
  INVALID_AMOUNT: 'Amount must be greater than zero',
  IDENTIFIER_REQUIRED: 'Email or referral code is required',
} as const;

/**
 * Wallet types a user may send to another user. POOL_BONUS stays
 * admin-approval-only and ADMIN_COMMISSION is not user-spendable, matching
 * the compound-transfer rules in the wallet module.
 */
export const P2P_TRANSFERABLE_WALLETS: WalletType[] = [
  WalletType.PRINCIPAL,
  WalletType.DEPOSIT_BONUS,
  WalletType.REFERRAL,
  WalletType.TRADING_PROFIT,
  WalletType.RANK_BONUS,
];

/**
 * P2P fee is always borne by the sender on top of the transferred amount:
 * sender is debited `amount + fee`, receiver gets the full `amount`.
 *
 * `P2P_FEE_PERCENT` — percent of the transferred amount (default 5).
 * `P2P_FEE_USER_ID` — when set, the fee is credited to that user's
 * ADMIN_COMMISSION wallet; otherwise the fee leaves circulation (burned)
 * and is only recorded in the ledger/transfer row.
 */
export const P2P_FEE_PERCENT = Number(process.env.P2P_FEE_PERCENT ?? 5);
export const P2P_FEE_USER_ID = process.env.P2P_FEE_USER_ID || null;

/** Wallet type the receiver always gets credited into. */
export const P2P_RECEIVER_WALLET = WalletType.PRINCIPAL;
