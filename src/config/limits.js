// Fraud and limit rules. All amounts are in USD so they apply equally to every currency.
const num = (key, fallback) => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

module.exports = {
  // Max total of user-initiated transactions (deposits, withdrawals, transfers out) per UTC day
  dailyLimitUsd: num('DAILY_LIMIT_USD', 10000),

  // "Multiple high-value transactions in a short time": at most highValueMaxCount transactions
  // of highValueThresholdUsd or more within highValueWindowMinutes; the next one is blocked
  highValueThresholdUsd: num('HIGH_VALUE_THRESHOLD_USD', 1000),
  highValueMaxCount: num('HIGH_VALUE_MAX_COUNT', 3),
  highValueWindowMinutes: num('HIGH_VALUE_WINDOW_MINUTES', 10),

  // Burst of transactions of any size: at most rapidMaxCount within rapidWindowSeconds
  rapidMaxCount: num('RAPID_MAX_COUNT', 10),
  rapidWindowSeconds: num('RAPID_WINDOW_SECONDS', 60),

  // A single transaction this large is allowed but flagged for review
  largeTransactionUsd: num('LARGE_TRANSACTION_USD', 5000),
};
