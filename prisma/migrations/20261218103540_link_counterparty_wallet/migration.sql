-- CreateIndex
CREATE INDEX "transactions_counterpartyWalletId_idx" ON "transactions"("counterpartyWalletId");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_counterpartyWalletId_fkey" FOREIGN KEY ("counterpartyWalletId") REFERENCES "wallets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
