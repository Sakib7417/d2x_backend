import { NotificationType, UserStatus } from '@prisma/client';
import { p2pRepository } from '../repository/p2p.repository';
import {
  P2P_ERRORS,
  P2P_FEE_PERCENT,
  P2P_FEE_USER_ID,
  P2P_RECEIVER_WALLET,
  P2P_TRANSFERABLE_WALLETS,
} from '../constants/p2p.constants';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../../utils/errors';
import { notificationService } from '../../notifications/service/notification.service';
import { P2PTransferInput, P2PTransfersQuery } from '../validator/p2p.validator';

export class P2PService {
  /**
   * Look up a recipient by email or referral code. Returns only display-safe
   * fields so the endpoint cannot be used to enumerate account details.
   */
  async lookup(identifier: string) {
    const user = await p2pRepository.findUserByIdentifier(identifier.trim());
    if (!user) {
      throw new NotFoundError(P2P_ERRORS.RECIPIENT_NOT_FOUND);
    }
    return {
      name: user.name ?? 'User',
      referralCode: user.referralCode,
      active: user.status === UserStatus.ACTIVE,
    };
  }

  /**
   * Transfer funds from one of the sender's wallets into the same-type wallet
   * of another user. Atomic — either both sides move or nothing does.
   */
  async transfer(userId: string, input: P2PTransferInput) {
    const amount = parseFloat(input.amount);
    if (!(amount > 0)) {
      throw new BadRequestError(P2P_ERRORS.INVALID_AMOUNT);
    }
    if (!P2P_TRANSFERABLE_WALLETS.includes(input.walletType)) {
      throw new BadRequestError(P2P_ERRORS.INVALID_WALLET_TYPE);
    }

    const sender = await p2pRepository.findUserById(userId);
    if (!sender) {
      throw new NotFoundError('User not found');
    }
    if (sender.status !== UserStatus.ACTIVE) {
      throw new ForbiddenError(P2P_ERRORS.USER_INACTIVE);
    }

    const receiver = await p2pRepository.findUserByIdentifier(input.recipient);
    if (!receiver) {
      throw new NotFoundError(P2P_ERRORS.RECIPIENT_NOT_FOUND);
    }
    if (receiver.id === userId) {
      throw new BadRequestError(P2P_ERRORS.SELF_TRANSFER);
    }
    if (receiver.status !== UserStatus.ACTIVE) {
      throw new BadRequestError(P2P_ERRORS.RECIPIENT_INACTIVE);
    }

    // Fee is borne by the sender on top of the amount: the receiver always
    // gets the full `amount` into PRINCIPAL, while the sender is debited
    // `amount + fee`. Rounded to 8 decimals to match the column precision.
    const feeAmount = Number(((amount * P2P_FEE_PERCENT) / 100).toFixed(8));

    const result = await p2pRepository.executeTransfer({
      senderId: userId,
      receiverId: receiver.id,
      senderWalletType: input.walletType,
      amount,
      feeAmount,
      feePercent: P2P_FEE_PERCENT,
      feeUserId: P2P_FEE_USER_ID,
    });

    // Notifications are best-effort and run after commit — a notification
    // failure must not roll back a completed money movement.
    const receiverName = receiver.name ?? 'a user';
    const senderName = sender.name ?? 'a user';
    try {
      await Promise.all([
        notificationService.sendToUser(
          userId,
          NotificationType.P2P_TRANSFER,
          'P2P transfer sent',
          `You sent ${amount} to ${receiverName} (fee ${feeAmount}).`,
          {
            transferId: result.transfer.id,
            amount: amount.toString(),
            feeAmount: feeAmount.toString(),
          },
        ),
        notificationService.sendToUser(
          receiver.id,
          NotificationType.P2P_TRANSFER,
          'P2P transfer received',
          `${senderName} sent you ${amount}.`,
          { transferId: result.transfer.id, amount: amount.toString() },
        ),
      ]);
    } catch {
      // swallow — see comment above
    }

    return {
      transfer: result.transfer,
      senderWallet: result.senderWallet,
      receiverWallet: result.receiverWallet,
      receiverWalletType: P2P_RECEIVER_WALLET,
      receiverName,
      feeAmount,
      feePercent: P2P_FEE_PERCENT,
      totalDebit: amount + feeAmount,
    };
  }

  async listTransfers(userId: string, query: P2PTransfersQuery) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    return p2pRepository.findTransfersForUser(userId, { page, limit });
  }
}

export const p2pService = new P2PService();
