-- AlterEnum
ALTER TYPE "TransactionCategory" ADD VALUE 'CURRENCY_CONVERSION';

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "exchangeRate" DECIMAL(18,8),
ADD COLUMN     "originalAmount" DECIMAL(18,2),
ADD COLUMN     "originalCurrency" VARCHAR(3);
