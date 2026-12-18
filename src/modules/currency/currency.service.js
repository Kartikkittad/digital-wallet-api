const { Prisma } = require('@prisma/client');
const { exchangeRates: config } = require('../../config/env');
const { SUPPORTED_CURRENCIES, CURRENCY_CODES, FALLBACK_RATES } = require('../../config/currencies');
const ApiError = require('../../utils/ApiError');

let cache = null;

const fallback = () => ({
  rates: FALLBACK_RATES.rates,
  updatedAt: FALLBACK_RATES.updatedAt,
  source: 'fallback',
});

const fetchLiveRates = async () => {
  const res = await fetch(config.apiUrl, { signal: AbortSignal.timeout(config.timeoutMs) });
  if (!res.ok) throw new Error(`Exchange rate API responded ${res.status}`);
  const body = await res.json();
  if (body.result !== 'success' || !body.rates) throw new Error('Exchange rate API returned no rates');

  const rates = {};
  for (const code of CURRENCY_CODES) {
    const rate = Number(body.rates[code]);
    if (!(rate > 0)) throw new Error(`Exchange rate API has no rate for ${code}`);
    rates[code] = rate;
  }
  return {
    rates,
    updatedAt: new Date(body.time_last_update_unix * 1000).toISOString(),
    source: 'live',
  };
};

const getRateTable = async () => {
  if (config.provider === 'static') return fallback();
  if (cache && Date.now() - cache.fetchedAt < config.cacheTtlMs) return cache;

  try {
    cache = { ...(await fetchLiveRates()), fetchedAt: Date.now() };
    return cache;
  } catch (err) {
    console.warn(`Using fallback exchange rates: ${err.message}`);
    return cache ? { ...cache, source: 'cached' } : fallback();
  }
};

const assertSupported = (code) => {
  if (!SUPPORTED_CURRENCIES[code]) {
    throw ApiError.badRequest(`Unsupported currency: ${code}`);
  }
};

const rateBetween = (table, from, to) =>
  new Prisma.Decimal(table.rates[to]).dividedBy(table.rates[from]);

const convertWith = (table, amount, from, to) => {
  assertSupported(from);
  assertSupported(to);
  const value = new Prisma.Decimal(amount);
  if (from === to) {
    return { amount: value, rate: null, from, to, source: null, ratesUpdatedAt: null };
  }
  const rate = rateBetween(table, from, to);
  return {
    amount: value.times(rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    rate: rate.toDecimalPlaces(8),
    from,
    to,
    source: table.source,
    ratesUpdatedAt: table.updatedAt,
  };
};

const convert = async (amount, from, to) => convertWith(await getRateTable(), amount, from, to);

const getRates = async (base) => {
  assertSupported(base);
  const table = await getRateTable();
  const rates = {};
  for (const code of CURRENCY_CODES) {
    rates[code] = Number(rateBetween(table, base, code).toDecimalPlaces(8));
  }
  return { base, rates, source: table.source, updatedAt: table.updatedAt };
};

const listCurrencies = () =>
  CURRENCY_CODES.map((code) => ({ code, name: SUPPORTED_CURRENCIES[code] }));

const clearCache = () => {
  cache = null;
};

module.exports = {
  getRateTable,
  convertWith,
  convert,
  getRates,
  listCurrencies,
  assertSupported,
  clearCache,
};
