const { Prisma } = require('@prisma/client');
const prisma = require('../../config/db');
const limits = require('../../config/limits');
const ApiError = require('../../utils/ApiError');
const { formatAmount } = require('../../utils/money');

const USER_INITIATED = ['DEPOSIT', 'WITHDRAWAL', 'TRANSFER_OUT'];

const startOfUtcDay = (now) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

const nextUtcMidnight = (now) => new Date(startOfUtcDay(now).getTime() + 24 * 60 * 60 * 1000);

class FraudBlockedError extends ApiError {
  constructor(rule, message, meta, amountUsd) {
    super(403, message, undefined, { code: rule, meta });
    this.rule = rule;
    this.amountUsd = amountUsd;
  }
}

const dailyUsage = async (db, walletId, now) => {
  const { _sum } = await db.transaction.aggregate({
    where: { walletId, category: { in: USER_INITIATED }, createdAt: { gte: startOfUtcDay(now) } },
    _sum: { amountUsd: true },
  });
  return _sum.amountUsd ?? new Prisma.Decimal(0);
};

const checkTransaction = async (tx, { walletId, amountUsd, now = new Date() }) => {
  const amount = new Prisma.Decimal(amountUsd);

  const used = await dailyUsage(tx, walletId, now);
  const limit = new Prisma.Decimal(limits.dailyLimitUsd);
  if (used.plus(amount).greaterThan(limit)) {
    const remaining = Prisma.Decimal.max(limit.minus(used), 0);
    throw new FraudBlockedError(
      'DAILY_LIMIT_EXCEEDED',
      `Daily transaction limit of ${formatAmount(limit)} USD exceeded`,
      {
        limitUsd: formatAmount(limit),
        usedTodayUsd: formatAmount(used),
        remainingTodayUsd: formatAmount(remaining),
        attemptedUsd: formatAmount(amount),
        resetsAt: nextUtcMidnight(now),
      },
      amount,
    );
  }

  const rapidSince = new Date(now.getTime() - limits.rapidWindowSeconds * 1000);
  const recentCount = await tx.transaction.count({
    where: { walletId, category: { in: USER_INITIATED }, createdAt: { gte: rapidSince } },
  });
  if (recentCount >= limits.rapidMaxCount) {
    throw new FraudBlockedError(
      'RAPID_TRANSACTIONS',
      `Suspicious activity: more than ${limits.rapidMaxCount} transactions in ${limits.rapidWindowSeconds} seconds. Please try again later.`,
      { windowSeconds: limits.rapidWindowSeconds, maxCount: limits.rapidMaxCount, recentCount },
      amount,
    );
  }

  if (amount.greaterThanOrEqualTo(limits.highValueThresholdUsd)) {
    const hvSince = new Date(now.getTime() - limits.highValueWindowMinutes * 60 * 1000);
    const highValueCount = await tx.transaction.count({
      where: {
        walletId,
        category: { in: USER_INITIATED },
        amountUsd: { gte: limits.highValueThresholdUsd },
        createdAt: { gte: hvSince },
      },
    });
    if (highValueCount >= limits.highValueMaxCount) {
      throw new FraudBlockedError(
        'HIGH_VALUE_VELOCITY',
        `Suspicious activity: more than ${limits.highValueMaxCount} transactions of ${limits.highValueThresholdUsd} USD or more within ${limits.highValueWindowMinutes} minutes. Please try again later.`,
        {
          thresholdUsd: formatAmount(new Prisma.Decimal(limits.highValueThresholdUsd)),
          windowMinutes: limits.highValueWindowMinutes,
          maxCount: limits.highValueMaxCount,
          recentHighValueCount: highValueCount,
        },
        amount,
      );
    }
  }

  const flags = [];
  if (amount.greaterThanOrEqualTo(limits.largeTransactionUsd)) {
    flags.push({
      rule: 'LARGE_TRANSACTION',
      message: `Large transaction of ${formatAmount(amount)} USD flagged for review`,
    });
  }
  return { flags };
};

const recordFlags = async (tx, { userId, transaction, flags }) => {
  for (const flag of flags) {
    await tx.fraudAlert.create({
      data: {
        userId,
        transactionId: transaction.id,
        rule: flag.rule,
        action: 'FLAGGED',
        category: transaction.category,
        amountUsd: transaction.amountUsd,
        message: flag.message,
      },
    });
  }
};

const withFraudAlerts = async ({ userId, category }, operation) => {
  try {
    return await operation();
  } catch (err) {
    if (err instanceof FraudBlockedError) {
      await prisma.fraudAlert.create({
        data: {
          userId,
          rule: err.rule,
          action: 'BLOCKED',
          category,
          amountUsd: err.amountUsd,
          message: err.message.slice(0, 255),
        },
      });
    }
    throw err;
  }
};

const getLimits = async (walletId, now = new Date()) => {
  const used = await dailyUsage(prisma, walletId, now);
  const limit = new Prisma.Decimal(limits.dailyLimitUsd);
  return {
    daily: {
      limitUsd: formatAmount(limit),
      usedTodayUsd: formatAmount(used),
      remainingTodayUsd: formatAmount(Prisma.Decimal.max(limit.minus(used), 0)),
      resetsAt: nextUtcMidnight(now),
      countsTowardsLimit: USER_INITIATED,
    },
    rules: {
      highValueVelocity: {
        thresholdUsd: limits.highValueThresholdUsd,
        maxCount: limits.highValueMaxCount,
        windowMinutes: limits.highValueWindowMinutes,
      },
      rapidTransactions: {
        maxCount: limits.rapidMaxCount,
        windowSeconds: limits.rapidWindowSeconds,
      },
      largeTransactionFlagUsd: limits.largeTransactionUsd,
    },
  };
};

const listAlerts = async (userId, { page, limit }) => {
  const where = { userId };
  const [rows, total] = await prisma.$transaction([
    prisma.fraudAlert.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.fraudAlert.count({ where }),
  ]);
  return {
    alerts: rows.map((a) => ({
      id: a.id,
      rule: a.rule,
      action: a.action,
      category: a.category,
      amountUsd: formatAmount(a.amountUsd),
      transactionId: a.transactionId,
      message: a.message,
      createdAt: a.createdAt,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
    },
  };
};

module.exports = {
  checkTransaction,
  recordFlags,
  withFraudAlerts,
  getLimits,
  listAlerts,
  FraudBlockedError,
  USER_INITIATED,
};
