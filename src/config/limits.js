const num = (key, fallback) => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

module.exports = {
  dailyLimitUsd: num('DAILY_LIMIT_USD', 10000),

  highValueThresholdUsd: num('HIGH_VALUE_THRESHOLD_USD', 1000),
  highValueMaxCount: num('HIGH_VALUE_MAX_COUNT', 3),
  highValueWindowMinutes: num('HIGH_VALUE_WINDOW_MINUTES', 10),

  rapidMaxCount: num('RAPID_MAX_COUNT', 10),
  rapidWindowSeconds: num('RAPID_WINDOW_SECONDS', 60),

  largeTransactionUsd: num('LARGE_TRANSACTION_USD', 5000),
};
