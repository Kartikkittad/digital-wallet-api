const { randomUUID } = require('crypto');
const { Prisma } = require('@prisma/client');
const prisma = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const { formatAmount } = require('../../utils/money');
const currencyService = require('../currency/currency.service');
const fraudService = require('../../services/fraud/fraud.service');

const toTransactionDto = (t) => ({
  id: t.id,
  type: t.type,
  category: t.category,
  amount: formatAmount(t.amount),
  currency: t.currency,
  balanceAfter: formatAmount(t.balanceAfter),
  amountUsd: formatAmount(t.amountUsd),
  isFlagged: t.isFlagged,
  reference: t.reference,
  counterpartyWalletId: t.counterpartyWalletId,
  originalAmount: t.originalAmount ? formatAmount(t.originalAmount) : null,
  originalCurrency: t.originalCurrency,
  exchangeRate: t.exchangeRate ? t.exchangeRate.toString() : null,
  // Present when the query included the counterparty wallet's owner
  ...(t.counterpartyWallet !== undefined && {
    counterparty: t.counterpartyWallet
      ? { name: t.counterpartyWallet.user.name, email: t.counterpartyWallet.user.email }
      : null,
  }),
  description: t.description,
  createdAt: t.createdAt,
});

const withCounterparty = {
  counterpartyWallet: { select: { user: { select: { name: true, email: true } } } },
};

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

// Converts the requested amount into the wallet's currency. Rejects amounts
// that round to 0.00 after conversion (e.g. 0.01 JPY into USD).
const toWalletCurrency = (table, amount, amountCurrency, walletCurrency) => {
  const conversion = currencyService.convertWith(table, amount, amountCurrency, walletCurrency);
  if (!conversion.amount.greaterThan(0)) {
    throw ApiError.badRequest('Amount is too small after currency conversion');
  }
  return conversion;
};

// Extra columns stored when an amount was converted
const conversionFields = (conversion, originalAmount) =>
  conversion.rate
    ? {
        originalAmount: new Prisma.Decimal(originalAmount),
        originalCurrency: conversion.from,
        exchangeRate: conversion.rate,
      }
    : {};

const conversionInfo = (conversion, originalAmount) =>
  conversion.rate
    ? {
        from: {
          currency: conversion.from,
          amount: formatAmount(new Prisma.Decimal(originalAmount)),
        },
        to: { currency: conversion.to, amount: formatAmount(conversion.amount) },
        rate: conversion.rate.toString(),
        ratesSource: conversion.source,
        ratesUpdatedAt: conversion.ratesUpdatedAt,
      }
    : null;

// USD value of the requested amount, used by the daily limit and fraud rules
const usdValue = (table, amount, amountCurrency) =>
  currencyService.convertWith(table, amount, amountCurrency, 'USD').amount;

const flagWarnings = (flags) => (flags.length ? flags.map((f) => f.message) : undefined);

const insufficientFunds = (wallet) =>
  ApiError.badRequest('Insufficient funds', [
    {
      field: 'amount',
      message: `Available balance is ${formatAmount(wallet.balance)} ${wallet.currency}`,
    },
  ]);

// "amount" is in "currency" (defaults to the wallet's currency) and is converted
// into the wallet's currency before it is applied.
const deposit = async ({ userId, amount, currency, description }) => {
  const table = await currencyService.getRateTable(); // network call outside the DB transaction

  return fraudService.withFraudAlerts({ userId, category: 'DEPOSIT' }, () =>
    prisma.$transaction(async (tx) => {
      const wallet = await lockWalletByUserId(tx, userId);
      const amountCurrency = currency ?? wallet.currency;
      const conversion = toWalletCurrency(table, amount, amountCurrency, wallet.currency);
      const amountUsd = usdValue(table, amount, amountCurrency);
      const { flags } = await fraudService.checkTransaction(tx, { walletId: wallet.id, amountUsd });
      const balanceAfter = wallet.balance.plus(conversion.amount);

      await tx.wallet.update({ where: { id: wallet.id }, data: { balance: balanceAfter } });
      const transaction = await tx.transaction.create({
        data: {
          walletId: wallet.id,
          type: 'CREDIT',
          category: 'DEPOSIT',
          amount: conversion.amount,
          currency: wallet.currency,
          balanceAfter,
          amountUsd,
          isFlagged: flags.length > 0,
          reference: randomUUID(),
          ...conversionFields(conversion, amount),
          description: description ?? null,
        },
      });
      await fraudService.recordFlags(tx, { userId, transaction, flags });

      return {
        transaction: toTransactionDto(transaction),
        conversion: conversionInfo(conversion, amount),
        balance: formatAmount(balanceAfter),
        currency: wallet.currency,
        warnings: flagWarnings(flags),
      };
    }),
  );
};

const withdraw = async ({ userId, amount, currency, description }) => {
  const table = await currencyService.getRateTable();

  return fraudService.withFraudAlerts({ userId, category: 'WITHDRAWAL' }, () =>
    prisma.$transaction(async (tx) => {
      const wallet = await lockWalletByUserId(tx, userId);
      const amountCurrency = currency ?? wallet.currency;
      const conversion = toWalletCurrency(table, amount, amountCurrency, wallet.currency);
      if (wallet.balance.lessThan(conversion.amount)) throw insufficientFunds(wallet);
      const amountUsd = usdValue(table, amount, amountCurrency);
      const { flags } = await fraudService.checkTransaction(tx, { walletId: wallet.id, amountUsd });
      const balanceAfter = wallet.balance.minus(conversion.amount);

      await tx.wallet.update({ where: { id: wallet.id }, data: { balance: balanceAfter } });
      const transaction = await tx.transaction.create({
        data: {
          walletId: wallet.id,
          type: 'DEBIT',
          category: 'WITHDRAWAL',
          amount: conversion.amount,
          currency: wallet.currency,
          balanceAfter,
          amountUsd,
          isFlagged: flags.length > 0,
          reference: randomUUID(),
          ...conversionFields(conversion, amount),
          description: description ?? null,
        },
      });
      await fraudService.recordFlags(tx, { userId, transaction, flags });

      return {
        transaction: toTransactionDto(transaction),
        conversion: conversionInfo(conversion, amount),
        balance: formatAmount(balanceAfter),
        currency: wallet.currency,
        warnings: flagWarnings(flags),
      };
    }),
  );
};

// "amount" is in "currency" (defaults to the sender's wallet currency). The sender is
// debited in their currency and the recipient credited in theirs, each converted.
const transfer = async ({ userId, recipientEmail, amount, currency, description }) => {
  const recipient = await prisma.user.findUnique({
    where: { email: recipientEmail },
    select: { id: true, name: true, email: true, wallet: { select: { id: true } } },
  });
  if (!recipient || !recipient.wallet) throw ApiError.notFound('Recipient not found');
  if (recipient.id === userId) throw ApiError.badRequest('You cannot transfer money to yourself');

  const sender = await prisma.wallet.findUnique({ where: { userId }, select: { id: true } });
  if (!sender) throw ApiError.notFound('Wallet not found');

  const table = await currencyService.getRateTable();

  return fraudService.withFraudAlerts({ userId, category: 'TRANSFER_OUT' }, () =>
    prisma.$transaction(async (tx) => {
      const wallets = await lockWalletsByIds(tx, [sender.id, recipient.wallet.id]);
      const from = wallets.get(sender.id);
      const to = wallets.get(recipient.wallet.id);

      const amountCurrency = currency ?? from.currency;
      const debit = toWalletCurrency(table, amount, amountCurrency, from.currency);
      const credit = toWalletCurrency(table, amount, amountCurrency, to.currency);
      if (from.balance.lessThan(debit.amount)) throw insufficientFunds(from);
      // Limits and fraud rules apply to the sender only
      const amountUsd = usdValue(table, amount, amountCurrency);
      const { flags } = await fraudService.checkTransaction(tx, { walletId: from.id, amountUsd });

      const fromBalanceAfter = from.balance.minus(debit.amount);
      const toBalanceAfter = to.balance.plus(credit.amount);
      const reference = randomUUID();

      await tx.wallet.update({ where: { id: from.id }, data: { balance: fromBalanceAfter } });
      await tx.wallet.update({ where: { id: to.id }, data: { balance: toBalanceAfter } });

      const debitTx = await tx.transaction.create({
        data: {
          walletId: from.id,
          type: 'DEBIT',
          category: 'TRANSFER_OUT',
          amount: debit.amount,
          currency: from.currency,
          balanceAfter: fromBalanceAfter,
          amountUsd,
          isFlagged: flags.length > 0,
          reference,
          counterpartyWalletId: to.id,
          ...conversionFields(debit, amount),
          description: description ?? null,
        },
      });
      await tx.transaction.create({
        data: {
          walletId: to.id,
          type: 'CREDIT',
          category: 'TRANSFER_IN',
          amount: credit.amount,
          currency: to.currency,
          balanceAfter: toBalanceAfter,
          amountUsd,
          reference,
          counterpartyWalletId: from.id,
          ...conversionFields(credit, amount),
          description: description ?? null,
        },
      });
      await fraudService.recordFlags(tx, { userId, transaction: debitTx, flags });

      return {
        transaction: toTransactionDto(debitTx),
        recipient: {
          name: recipient.name,
          email: recipient.email,
          received: { amount: formatAmount(credit.amount), currency: to.currency },
        },
        conversion: conversionInfo(debit, amount),
        balance: formatAmount(fromBalanceAfter),
        currency: from.currency,
        warnings: flagWarnings(flags),
      };
    }),
  );
};

const getWalletIdForUser = async (userId) => {
  const wallet = await prisma.wallet.findUnique({ where: { userId }, select: { id: true } });
  if (!wallet) throw ApiError.notFound('Wallet not found');
  return wallet.id;
};

// Turns "2026-12-18" into the start of the next day so "to" includes that whole day.
const endBoundary = (date, raw) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + 1);
    return { lt: next };
  }
  return { lte: date };
};

const listTransactions = async (userId, query) => {
  const { page, limit, type, category, from, to, sort, rawTo } = query;
  const walletId = await getWalletIdForUser(userId);

  const where = { walletId };
  if (type) where.type = type;
  if (category) where.category = category;
  if (from || to) {
    where.createdAt = {
      ...(from && { gte: from }),
      ...(to && endBoundary(to, rawTo)),
    };
  }

  const [rows, total, totals] = await prisma.$transaction([
    prisma.transaction.findMany({
      where,
      include: withCounterparty,
      orderBy: [{ createdAt: sort }, { id: sort }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.transaction.count({ where }),
    prisma.transaction.groupBy({ by: ['type'], where, _sum: { amount: true } }),
  ]);

  const sumOf = (t) => totals.find((g) => g.type === t)?._sum.amount ?? new Prisma.Decimal(0);

  return {
    transactions: rows.map(toTransactionDto),
    summary: {
      totalCredit: formatAmount(sumOf('CREDIT')),
      totalDebit: formatAmount(sumOf('DEBIT')),
    },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
    },
  };
};

const getTransaction = async (userId, id) => {
  const walletId = await getWalletIdForUser(userId);
  // Filtering by walletId means users can only ever see their own transactions
  const transaction = await prisma.transaction.findFirst({
    where: { id, walletId },
    include: withCounterparty,
  });
  if (!transaction) throw ApiError.notFound('Transaction not found');
  return toTransactionDto(transaction);
};

module.exports = {
  deposit,
  withdraw,
  transfer,
  listTransactions,
  getTransaction,
  toTransactionDto,
};
