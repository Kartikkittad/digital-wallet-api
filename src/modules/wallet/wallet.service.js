const { randomUUID } = require('crypto');
const prisma = require('../../config/db');
const currencyService = require('../currency/currency.service');
const ApiError = require('../../utils/ApiError');
const { formatAmount } = require('../../utils/money');

const toWalletDto = (wallet) => ({
  id: wallet.id,
  balance: formatAmount(wallet.balance),
  currency: wallet.currency,
  createdAt: wallet.createdAt,
  updatedAt: wallet.updatedAt,
});

const getWalletByUserId = async (userId) => {
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) throw ApiError.notFound('Wallet not found');
  return wallet;
};

const getWallet = async (userId) => toWalletDto(await getWalletByUserId(userId));

const getBalance = async (userId) => {
  const wallet = await getWalletByUserId(userId);
  return { balance: formatAmount(wallet.balance), currency: wallet.currency };
};

/**
 * Switches the wallet to another currency and converts the balance at the current
 * rate. A non-zero balance is recorded as two CURRENCY_CONVERSION transactions
 * (DEBIT in the old currency, CREDIT in the new) so the history stays complete.
 */
const changeCurrency = async (userId, currency) => {
  const table = await currencyService.getRateTable(); // network call outside the DB transaction

  return prisma.$transaction(async (tx) => {
    const [wallet] = await tx.$queryRaw`
      SELECT "id", "balance", "currency" FROM "wallets" WHERE "userId" = ${userId} FOR UPDATE`;
    if (!wallet) throw ApiError.notFound('Wallet not found');
    if (wallet.currency === currency) {
      throw ApiError.badRequest(`Wallet already uses ${currency}`);
    }

    const conversion = currencyService.convertWith(table, wallet.balance, wallet.currency, currency);
    const updated = await tx.wallet.update({
      where: { id: wallet.id },
      data: { currency, balance: conversion.amount },
    });

    if (wallet.balance.greaterThan(0)) {
      const reference = randomUUID();
      const amountUsd = currencyService.convertWith(table, wallet.balance, wallet.currency, 'USD').amount;
      const description = `Wallet currency changed from ${wallet.currency} to ${currency}`;
      await tx.transaction.create({
        data: {
          walletId: wallet.id,
          type: 'DEBIT',
          category: 'CURRENCY_CONVERSION',
          amount: wallet.balance,
          currency: wallet.currency,
          balanceAfter: 0,
          amountUsd,
          reference,
          description,
        },
      });
      // A balance can round to 0.00 (e.g. 0.01 JPY -> USD); amounts must be > 0, so skip then
      if (conversion.amount.greaterThan(0)) {
        await tx.transaction.create({
          data: {
            walletId: wallet.id,
            type: 'CREDIT',
            category: 'CURRENCY_CONVERSION',
            amount: conversion.amount,
            currency,
            balanceAfter: conversion.amount,
            amountUsd,
            reference,
            originalAmount: wallet.balance,
            originalCurrency: wallet.currency,
            exchangeRate: conversion.rate,
            description,
          },
        });
      }
    }

    return {
      wallet: toWalletDto(updated),
      conversion: {
        from: { currency: wallet.currency, balance: formatAmount(wallet.balance) },
        to: { currency, balance: formatAmount(conversion.amount) },
        rate: conversion.rate.toString(),
        ratesSource: conversion.source,
        ratesUpdatedAt: conversion.ratesUpdatedAt,
      },
    };
  });
};

module.exports = { getWallet, getBalance, changeCurrency, getWalletByUserId, toWalletDto };
