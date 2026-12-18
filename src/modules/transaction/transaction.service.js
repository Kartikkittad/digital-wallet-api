const { randomUUID } = require('crypto');
const { Prisma } = require('@prisma/client');
const prisma = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const { formatAmount } = require('../../utils/money');

const toTransactionDto = (t) => ({
  id: t.id,
  type: t.type,
  category: t.category,
  amount: formatAmount(t.amount),
  currency: t.currency,
  balanceAfter: formatAmount(t.balanceAfter),
  reference: t.reference,
  counterpartyWalletId: t.counterpartyWalletId,
  description: t.description,
  createdAt: t.createdAt,
});

// Locks the user's wallet row until the surrounding DB transaction ends, so
// concurrent requests on the same wallet run one after another.
const lockWalletByUserId = async (tx, userId) => {
  const [wallet] = await tx.$queryRaw`
    SELECT "id", "balance", "currency" FROM "wallets"
    WHERE "userId" = ${userId}
    FOR UPDATE`;
  if (!wallet) throw ApiError.notFound('Wallet not found');
  return wallet;
};

// Locks several wallets in a fixed (id) order. Two transfers in opposite
// directions (A->B and B->A) then can't deadlock each other.
const lockWalletsByIds = async (tx, ids) => {
  const rows = await tx.$queryRaw`
    SELECT "id", "userId", "balance", "currency" FROM "wallets"
    WHERE "id" IN (${Prisma.join(ids)})
    ORDER BY "id"
    FOR UPDATE`;
  return new Map(rows.map((w) => [w.id, w]));
};

const deposit = async ({ userId, amount, description }) => {
  const value = new Prisma.Decimal(amount);

  return prisma.$transaction(async (tx) => {
    const wallet = await lockWalletByUserId(tx, userId);
    const balanceAfter = wallet.balance.plus(value);

    await tx.wallet.update({ where: { id: wallet.id }, data: { balance: balanceAfter } });
    const transaction = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: 'CREDIT',
        category: 'DEPOSIT',
        amount: value,
        currency: wallet.currency,
        balanceAfter,
        reference: randomUUID(),
        description: description ?? null,
      },
    });

    return {
      transaction: toTransactionDto(transaction),
      balance: formatAmount(balanceAfter),
      currency: wallet.currency,
    };
  });
};

const withdraw = async ({ userId, amount, description }) => {
  const value = new Prisma.Decimal(amount);

  return prisma.$transaction(async (tx) => {
    const wallet = await lockWalletByUserId(tx, userId);
    if (wallet.balance.lessThan(value)) {
      throw ApiError.badRequest('Insufficient funds', [
        { field: 'amount', message: `Available balance is ${formatAmount(wallet.balance)} ${wallet.currency}` },
      ]);
    }
    const balanceAfter = wallet.balance.minus(value);

    await tx.wallet.update({ where: { id: wallet.id }, data: { balance: balanceAfter } });
    const transaction = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        type: 'DEBIT',
        category: 'WITHDRAWAL',
        amount: value,
        currency: wallet.currency,
        balanceAfter,
        reference: randomUUID(),
        description: description ?? null,
      },
    });

    return {
      transaction: toTransactionDto(transaction),
      balance: formatAmount(balanceAfter),
      currency: wallet.currency,
    };
  });
};

const transfer = async ({ userId, recipientEmail, amount, description }) => {
  const value = new Prisma.Decimal(amount);

  const recipient = await prisma.user.findUnique({
    where: { email: recipientEmail },
    select: { id: true, name: true, email: true, wallet: { select: { id: true } } },
  });
  if (!recipient || !recipient.wallet) throw ApiError.notFound('Recipient not found');
  if (recipient.id === userId) throw ApiError.badRequest('You cannot transfer money to yourself');

  const sender = await prisma.wallet.findUnique({ where: { userId }, select: { id: true } });
  if (!sender) throw ApiError.notFound('Wallet not found');

  return prisma.$transaction(async (tx) => {
    const wallets = await lockWalletsByIds(tx, [sender.id, recipient.wallet.id]);
    const from = wallets.get(sender.id);
    const to = wallets.get(recipient.wallet.id);

    // Cross-currency conversion is added with the multi-currency feature
    if (from.currency !== to.currency) {
      throw ApiError.badRequest('Sender and recipient wallets use different currencies');
    }
    if (from.balance.lessThan(value)) {
      throw ApiError.badRequest('Insufficient funds', [
        { field: 'amount', message: `Available balance is ${formatAmount(from.balance)} ${from.currency}` },
      ]);
    }

    const fromBalanceAfter = from.balance.minus(value);
    const toBalanceAfter = to.balance.plus(value);
    const reference = randomUUID();

    await tx.wallet.update({ where: { id: from.id }, data: { balance: fromBalanceAfter } });
    await tx.wallet.update({ where: { id: to.id }, data: { balance: toBalanceAfter } });

    const debit = await tx.transaction.create({
      data: {
        walletId: from.id,
        type: 'DEBIT',
        category: 'TRANSFER_OUT',
        amount: value,
        currency: from.currency,
        balanceAfter: fromBalanceAfter,
        reference,
        counterpartyWalletId: to.id,
        description: description ?? null,
      },
    });
    await tx.transaction.create({
      data: {
        walletId: to.id,
        type: 'CREDIT',
        category: 'TRANSFER_IN',
        amount: value,
        currency: to.currency,
        balanceAfter: toBalanceAfter,
        reference,
        counterpartyWalletId: from.id,
        description: description ?? null,
      },
    });

    return {
      transaction: toTransactionDto(debit),
      recipient: { name: recipient.name, email: recipient.email },
      balance: formatAmount(fromBalanceAfter),
      currency: from.currency,
    };
  });
};

module.exports = { deposit, withdraw, transfer, toTransactionDto };
