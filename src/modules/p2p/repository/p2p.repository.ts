import { prisma } from '../../../prisma/client';
import {
  LedgerType,
  Prisma,
  ReferenceType,
  WalletType,
} from '@prisma/client';
import { BadRequestError } from '../../../utils/errors';
import { P2P_ERRORS } from '../constants/p2p.constants';

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  referralCode: true,
  status: true,
  deletedAt: true,
} as const;

export class P2PRepository {
  /**
   * Resolve a recipient by referral code first, then by email
   * (case-insensitive). Returns the public-safe field set only — the full
   * User row carries a password hash and must never leave the service layer.
   */
  async findUserByIdentifier(identifier: string) {
    return prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { referralCode: identifier },
          { email: { equals: identifier, mode: 'insensitive' } },
        ],
      },
      select: SAFE_USER_SELECT,
    });
  }

  async findUserById(id: string) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: SAFE_USER_SELECT,
    });
  }

  /**
   * Execute the transfer atomically:
   *   debit sender wallet by (amount + fee) -> credit receiver's PRINCIPAL
   *   wallet by amount -> optional fee credit -> P2PTransfer row ->
   *   ledger entries for every balance movement.
   *
   * The debit uses `updateMany` guarded by `balance >= total` so two
   * concurrent transfers cannot both pass a read-then-write balance check —
   * the database itself rejects the second one.
   */
  async executeTransfer(params: {
    senderId: string;
    receiverId: string;
    senderWalletType: WalletType;
    amount: number;
    feeAmount: number;
    feePercent: number;
    feeUserId: string | null;
  }) {
    const {
      senderId,
      receiverId,
      senderWalletType,
      amount,
      feeAmount,
      feePercent,
      feeUserId,
    } = params;
    const totalDebit = amount + feeAmount;

    return prisma.$transaction(async (tx) => {
      const senderWallet = await tx.wallet.findUnique({
        where: { userId_type: { userId: senderId, type: senderWalletType } },
      });
      if (!senderWallet) {
        throw new BadRequestError(P2P_ERRORS.INSUFFICIENT_BALANCE);
      }

      // Receiver always gets credited into PRINCIPAL.
      let receiverWallet = await tx.wallet.findUnique({
        where: {
          userId_type: { userId: receiverId, type: WalletType.PRINCIPAL },
        },
      });
      if (!receiverWallet) {
        receiverWallet = await tx.wallet.create({
          data: { userId: receiverId, type: WalletType.PRINCIPAL },
        });
      }

      let feeWallet = null;
      if (feeUserId && feeAmount > 0) {
        feeWallet = await tx.wallet.findUnique({
          where: {
            userId_type: { userId: feeUserId, type: WalletType.ADMIN_COMMISSION },
          },
        });
        if (!feeWallet) {
          feeWallet = await tx.wallet.create({
            data: { userId: feeUserId, type: WalletType.ADMIN_COMMISSION },
          });
        }
      }

      const senderBefore = Number(senderWallet.balance);
      const receiverBefore = Number(receiverWallet.balance);
      const feeBefore = feeWallet ? Number(feeWallet.balance) : 0;

      const debit = await tx.wallet.updateMany({
        where: { id: senderWallet.id, balance: { gte: totalDebit } },
        data: {
          balance: { decrement: totalDebit },
          totalDebit: { increment: totalDebit },
        },
      });
      if (debit.count !== 1) {
        throw new BadRequestError(P2P_ERRORS.INSUFFICIENT_BALANCE);
      }

      const receiverUpdated = await tx.wallet.update({
        where: { id: receiverWallet.id },
        data: {
          balance: { increment: amount },
          totalCredit: { increment: amount },
        },
      });

      const senderUpdated = await tx.wallet.findUniqueOrThrow({
        where: { id: senderWallet.id },
      });

      const transfer = await tx.p2PTransfer.create({
        data: {
          senderId,
          receiverId,
          walletType: senderWalletType,
          amount,
          feeAmount,
          feePercent,
        },
      });

      await tx.ledger.create({
        data: {
          userId: senderId,
          walletId: senderWallet.id,
          type: LedgerType.P2P_TRANSFER,
          referenceId: transfer.id,
          referenceType: ReferenceType.P2P_TRANSFER,
          beforeBalance: senderBefore,
          afterBalance: Number(senderUpdated.balance),
          credit: 0,
          debit: totalDebit,
          description:
            feeAmount > 0
              ? `P2P transfer of ${amount} sent (${feePercent}% fee ${feeAmount} included)`
              : `P2P transfer of ${amount} sent`,
        },
      });

      await tx.ledger.create({
        data: {
          userId: receiverId,
          walletId: receiverWallet.id,
          type: LedgerType.P2P_TRANSFER,
          referenceId: transfer.id,
          referenceType: ReferenceType.P2P_TRANSFER,
          beforeBalance: receiverBefore,
          afterBalance: Number(receiverUpdated.balance),
          credit: amount,
          debit: 0,
          description: `P2P transfer of ${amount} received`,
        },
      });

      let feeWalletUpdated = null;
      if (feeWallet && feeUserId && feeAmount > 0) {
        feeWalletUpdated = await tx.wallet.update({
          where: { id: feeWallet.id },
          data: {
            balance: { increment: feeAmount },
            totalCredit: { increment: feeAmount },
          },
        });

        await tx.ledger.create({
          data: {
            userId: feeUserId,
            walletId: feeWallet.id,
            type: LedgerType.P2P_TRANSFER,
            referenceId: transfer.id,
            referenceType: ReferenceType.P2P_TRANSFER,
            beforeBalance: feeBefore,
            afterBalance: Number(feeWalletUpdated.balance),
            credit: feeAmount,
            debit: 0,
            description: `P2P transfer fee (${feePercent}%)`,
          },
        });
      }

      return {
        transfer,
        senderWallet: senderUpdated,
        receiverWallet: receiverUpdated,
        feeWallet: feeWalletUpdated,
      };
    });
  }

  /**
   * Combined sent + received history for a user, newest first.
   */
  async findTransfersForUser(
    userId: string,
    options: { page: number; limit: number },
  ) {
    const where: Prisma.P2PTransferWhereInput = {
      OR: [{ senderId: userId }, { receiverId: userId }],
    };

    const [items, total] = await Promise.all([
      prisma.p2PTransfer.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (options.page - 1) * options.limit,
        take: options.limit,
        include: {
          sender: { select: { id: true, name: true, referralCode: true } },
          receiver: { select: { id: true, name: true, referralCode: true } },
        },
      }),
      prisma.p2PTransfer.count({ where }),
    ]);

    return {
      items,
      total,
      page: options.page,
      limit: options.limit,
      totalPages: Math.ceil(total / options.limit),
    };
  }
}

export const p2pRepository = new P2PRepository();
