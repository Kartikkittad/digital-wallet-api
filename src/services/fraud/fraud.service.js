const { Prisma } = require('@prisma/client');
const prisma = require('../../config/db');
const limits = require('../../config/limits');
const ApiError = require('../../utils/ApiError');
const { formatAmount } = require('../../utils/money');

// Transactions the user started. Incoming transfers and currency conversions
// don't count towards limits: the user didn't initiate them.
const USER_INITIATED = ['DEPOSIT', 'WITHDRAWAL', 'TRANSFER_OUT'];

const startOfUtcDay = (now) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

const nextUtcMidnight = (now) => new Date(startOfUtcDay(now).getTime() + 24 * 60 * 60 * 1000);

// Thrown inside the DB transaction; caught by recordBlockedAlert after rollback
class FraudBlockedError extends ApiError {
  constructor(rule, message, meta, amountUsd) {
    super(403, message, undefined, { code: rule, meta });
    this.rule = rule;
    this.amountUsd = amountUsd; // attempted amount, for the BLOCKED alert
  }
}

const dailyUsage = async (db, walletId, now) => {
  const { _sum } = await db.transaction.aggregate({
    where: { walletId, category: { in: USER_INITIATED }, createdAt: { gte: startOfUtcDay(now) } },
    _sum: { amountUsd: true },
  });
  return _sum.amountUsd ?? new Prisma.Decimal(0);
};

/**
 * Runs every rule for a user-initiated transaction. Call it inside the DB transaction
 * after locking the wallet, so concurrent requests are checked one at a time.
 * Throws FraudBlockedError when a blocking rule fires; otherwise returns the
 * non-blocking flags (e.g. LARGE_TRANSACTION) to record with the transaction.
 */
const checkTransaction = async (tx, { walletId, amountUsd, now = new Date() }) => {
  const amount = new Prisma.Decimal(amountUsd);

  // 1. Daily limit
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

  // 2. Too many transactions of any size in a short burst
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

  // 3. Multiple high-value transactions in a short time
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

  // 4. Non-blocking: very large single transaction
  const flags = [];
  if (amount.greaterThanOrEqualTo(limits.largeTransactionUsd)) {
    flags.push({
      rule: 'LARGE_TRANSACTION',
      message: `Large transaction of ${formatAmount(amount)} USD flagged for review`,
    });
  }
  return { flags };
};

// Saves FLAGGED alerts for an allowed transaction (call inside the same DB transaction).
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

/**
 * Runs a money operation; if a fraud rule blocks it, the DB transaction has already
 * rolled back, so the BLOCKED alert is saved separately here before re-throwing.
 */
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
