-- AlterEnum
ALTER TYPE "LedgerType" ADD VALUE 'P2P_TRANSFER';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'P2P_TRANSFER';

-- AlterEnum
ALTER TYPE "ReferenceType" ADD VALUE 'P2P_TRANSFER';

-- CreateTable
CREATE TABLE "p2p_transfers" (
    "id" TEXT NOT NULL,
    "sender_id" TEXT NOT NULL,
    "receiver_id" TEXT NOT NULL,
    "wallet_type" "WalletType" NOT NULL,
    "amount" DECIMAL(20,8) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "p2p_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "p2p_transfers_sender_id_idx" ON "p2p_transfers"("sender_id");

-- CreateIndex
CREATE INDEX "p2p_transfers_receiver_id_idx" ON "p2p_transfers"("receiver_id");

-- CreateIndex
CREATE INDEX "p2p_transfers_createdAt_idx" ON "p2p_transfers"("createdAt");

-- AddForeignKey
ALTER TABLE "p2p_transfers" ADD CONSTRAINT "p2p_transfers_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "p2p_transfers" ADD CONSTRAINT "p2p_transfers_receiver_id_fkey" FOREIGN KEY ("receiver_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

