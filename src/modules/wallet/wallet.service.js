const prisma = require('../../config/db');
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

module.exports = { getWallet, getBalance, getWalletByUserId, toWalletDto };
