const SUPPORTED_CURRENCIES = {
  USD: 'US Dollar',
  EUR: 'Euro',
  GBP: 'British Pound',
  INR: 'Indian Rupee',
  JPY: 'Japanese Yen',
  AUD: 'Australian Dollar',
  CAD: 'Canadian Dollar',
  CHF: 'Swiss Franc',
  CNY: 'Chinese Yuan',
  SGD: 'Singapore Dollar',
  AED: 'UAE Dirham',
};

const CURRENCY_CODES = Object.keys(SUPPORTED_CURRENCIES);

const DEFAULT_CURRENCY = 'USD';

const FALLBACK_RATES = {
  base: 'USD',
  updatedAt: '2026-12-18T00:02:31.000Z',
  rates: {
    USD: 1,
    EUR: 0.93337,
    GBP: 0.782496,
    INR: 92.390491,
    JPY: 161.557492,
    AUD: 1.553516,
    CAD: 1.443746,
    CHF: 0.868161,
    CNY: 6.713024,
    SGD: 1.301914,
    AED: 3.6725,
  },
};

module.exports = { SUPPORTED_CURRENCIES, CURRENCY_CODES, DEFAULT_CURRENCY, FALLBACK_RATES };
