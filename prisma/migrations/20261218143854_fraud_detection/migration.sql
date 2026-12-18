-- CreateEnum
CREATE TYPE "FraudRule" AS ENUM ('DAILY_LIMIT_EXCEEDED', 'HIGH_VALUE_VELOCITY', 'RAPID_TRANSACTIONS', 'LARGE_TRANSACTION');

-- CreateEnum
CREATE TYPE "FraudAction" AS ENUM ('BLOCKED', 'FLAGGED');

-- AlterTable: add amountUsd as nullable first so existing rows can be filled in
ALTER TABLE "transactions" ADD COLUMN     "amountUsd" DECIMAL(18,2),
ADD COLUMN     "isFlagged" BOOLEAN NOT NULL DEFAULT false;

-- Backfill existing transactions using the built-in rate snapshot (units per 1 USD,
-- same values as FALLBACK_RATES in src/config/currencies.js)
UPDATE "transactions"
SET "amountUsd" = ROUND(
    "amount" / CASE "currency"
        WHEN 'USD' THEN 1
        WHEN 'EUR' THEN 0.93337
        WHEN 'GBP' THEN 0.782496
        WHEN 'INR' THEN 92.390491
        WHEN 'JPY' THEN 161.557492
        WHEN 'AUD' THEN 1.553516
        WHEN 'CAD' THEN 1.443746
        WHEN 'CHF' THEN 0.868161
        WHEN 'CNY' THEN 6.713024
        WHEN 'SGD' THEN 1.301914
        WHEN 'AED' THEN 3.6725
    END, 2);

ALTER TABLE "transactions" ALTER COLUMN "amountUsd" SET NOT NULL;

-- CreateTable
CREATE TABLE "fraud_alerts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "transactionId" TEXT,
    "rule" "FraudRule" NOT NULL,
    "action" "FraudAction" NOT NULL,
    "category" "TransactionCategory" NOT NULL,
    "amountUsd" DECIMAL(18,2) NOT NULL,
    "message" VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fraud_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fraud_alerts_userId_createdAt_idx" ON "fraud_alerts"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "transactions_walletId_category_createdAt_idx" ON "transactions"("walletId", "category", "createdAt");

-- AddForeignKey
ALTER TABLE "fraud_alerts" ADD CONSTRAINT "fraud_alerts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fraud_alerts" ADD CONSTRAINT "fraud_alerts_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
