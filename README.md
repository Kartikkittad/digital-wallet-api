# Digital Wallet API

A mini digital wallet REST API built with **Node.js, Express 5, PostgreSQL and Prisma**.

| # | Module | Status |
|---|--------|--------|
| 1 | User registration & authentication (JWT) | ✅ Done |
| 2 | Wallet management | ✅ Done |
| 3 | Fund transactions (add, transfer, withdraw) | ✅ Done |
| 4 | Transaction history | ✅ Done |
| F1 | Multi-currency support | ✅ Done |
| F2 | Fraud detection & daily limits | ✅ Done |
| F3 | Rate limiting & throttling | ✅ Done |

## Tech stack

Node.js, Express 5, PostgreSQL and Prisma 6. Every external package, service and tool is listed in [Dependencies and external sources](#dependencies-and-external-sources).

## Getting started

### 1. Prerequisites
- Node.js 18.18 or newer (required by Prisma 6; developed on Node 22)
- PostgreSQL 13 or newer, installed locally (a migration uses `gen_random_uuid()`, available from 13; developed on PostgreSQL 18)

### 2. Install
```bash
npm install
```

### 3. Configure environment
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env              # macOS / Linux / Git Bash
Copy-Item .env.example .env       # Windows PowerShell
```
| Variable | Description |
|----------|-------------|
| `PORT` | Port the API listens on (default `3000`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used to sign JWTs |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1d`, `12h` |
| `BCRYPT_SALT_ROUNDS` | bcrypt cost factor (default `10`) |
| `EXCHANGE_RATE_PROVIDER` | `live` (default) or `static` (built-in rates only, no network) |
| `EXCHANGE_RATE_API_URL` | Rate source (default `https://open.er-api.com/v6/latest/USD`, free, no key) |
| `EXCHANGE_RATE_CACHE_MINUTES` | How long live rates are cached (default `60`) |
| `DAILY_LIMIT_USD` | Daily limit per user (default `10000`) |
| `HIGH_VALUE_THRESHOLD_USD`, `HIGH_VALUE_MAX_COUNT`, `HIGH_VALUE_WINDOW_MINUTES` | High-value burst rule (defaults `1000`, `3`, `10`) |
| `RAPID_MAX_COUNT`, `RAPID_WINDOW_SECONDS` | Rapid-fire rule (defaults `10`, `60`) |
| `LARGE_TRANSACTION_USD` | Single transactions this large are flagged (default `5000`) |
| `RATE_LIMIT_ENABLED` | `true` (default) or `false` to switch rate limiting off |
| `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_PER_HOUR` | Requests per user (or IP) per minute and per hour (defaults `60`, `1000`) |
| `THROTTLE_AFTER_PER_MINUTE`, `THROTTLE_DELAY_STEP_MS`, `THROTTLE_MAX_DELAY_MS` | Slow-down settings (defaults `30`, `250`, `3000`) |
| `AUTH_RATE_LIMIT`, `AUTH_RATE_LIMIT_WINDOW_MINUTES` | Login/register attempts per IP (defaults `20` per `15` minutes) |
| `TRUST_PROXY` | Number of proxies in front of the app, so the real client IP is used (default `0`) |

### 4. Create the database tables
```bash
npm run db:migrate
```
(Prisma creates the `digital_wallet` database if it does not exist.)

> **Windows:** stop the running server (Ctrl + C) before running migrations. The running server keeps Prisma's engine file open, so Prisma can't regenerate its client and the migration stops part-way.

Other database scripts:

| Script | What it does |
|--------|--------------|
| `npm run db:migrate` | Apply migrations in development (and regenerate the Prisma client) |
| `npm run db:deploy` | Apply pending migrations only, e.g. in production |
| `npm run db:studio` | Open Prisma Studio to browse the tables in a browser |

### 5. Run
```bash
npm run dev     # with auto-reload
npm start       # production mode
```
Health check: `GET http://localhost:3000/health`

## API documentation (Swagger)

With the server running, open **http://localhost:3000/api-docs** for interactive docs. You can call every endpoint from the browser: register or log in, click **Authorize**, paste the token, then try the protected endpoints.

- Spec source: [`docs/swagger.yaml`](docs/swagger.yaml) (OpenAPI 3.0)
- Raw JSON spec: `GET http://localhost:3000/api-docs.json`

## API reference

Base URL: `http://localhost:3000/api/v1`

All responses share one shape:
```json
{ "success": true, "message": "...", "data": { } }
{ "success": false, "message": "...", "details": [ ] }
```

### Auth

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/register` | No | Register a new user |
| POST | `/auth/login` | No | Log in and get a JWT |
| GET | `/auth/me` | Bearer token | Get the logged-in user |

#### `POST /auth/register`
```json
{ "name": "Alice", "email": "alice@example.com", "password": "secret123", "currency": "USD" }
```
Rules: name 2–100 chars; `currency` is optional (default `USD`) and sets the wallet currency; valid email (stored lowercase); password 8–72 chars with at least one letter and one number.

Responses: `201` created (returns `user` and `token`), `400` validation failed, `409` email already registered.

#### `POST /auth/login`
```json
{ "email": "alice@example.com", "password": "secret123" }
```
Responses: `200` (returns `user` and `token`), `401` invalid email or password.

#### `GET /auth/me`
Header: `Authorization: Bearer <token>`

Responses: `200` user details, `401` missing, invalid or expired token.

### Wallet

Every user gets exactly one wallet, created automatically in the same database transaction as their account (the database also enforces one wallet per user). New wallets start at `0.00` in the currency chosen at registration (default `USD`). Amounts are returned as strings with 2 decimals so no precision is lost.

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/wallet` | Bearer token | Get the user's wallet |
| GET | `/wallet/balance` | Bearer token | Get the current balance |
| PATCH | `/wallet/currency` | Bearer token | Change wallet currency (converts the balance) |

#### `GET /wallet`
```json
{
  "success": true,
  "data": {
    "wallet": {
      "id": "8f1c...",
      "balance": "0.00",
      "currency": "USD",
      "createdAt": "2026-12-18T09:00:00.000Z",
      "updatedAt": "2026-12-18T09:00:00.000Z"
    }
  }
}
```

#### `GET /wallet/balance`
```json
{ "success": true, "data": { "balance": "0.00", "currency": "USD" } }
```

### Currencies (multi-currency support)

Supported: `USD, EUR, GBP, INR, JPY, AUD, CAD, CHF, CNY, SGD, AED`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/currencies` | No | List supported currencies |
| GET | `/currencies/rates?base=USD` | No | Exchange rates against a base currency |
| GET | `/currencies/convert?amount=100&from=USD&to=INR` | No | Convert an amount |

**How it works**
- **Wallet currency:** chosen at registration (`"currency": "INR"`) or changed later with `PATCH /wallet/currency`. Changing it converts the balance and records two `CURRENCY_CONVERSION` transactions (DEBIT in the old currency, CREDIT in the new) so the history stays complete.
- **Convert on the fly:** deposit, withdraw and transfer accept an optional `currency` for the amount. `{ "amount": 100, "currency": "EUR" }` into a USD wallet credits 107.14 USD.
- **Cross-currency transfers:** the sender is debited in their currency and the recipient credited in theirs. Alice (USD) sending 50 gives Priya (INR) 4619.52 INR.
- **Audit:** converted transactions store `originalAmount`, `originalCurrency` and the `exchangeRate` used. Responses include a `conversion` block.
- **Rates:** live from [open.er-api.com](https://open.er-api.com) (free, no API key), cached for 60 minutes. If the API is unreachable, the last live rates are used, then a built-in snapshot, so the app works offline. Each response says which: `live`, `cached` or `fallback`.
- **The API only supplies rates; the app does the conversion.** open.er-api.com is called once (then cached) to get the rate table. Every conversion is calculated locally by this app using that table, so converting an amount never makes a network call.
- **No currency package:** rates are fetched with Node's built-in `fetch` (see `src/modules/currency/currency.service.js`). The built-in snapshot lives in `src/config/currencies.js`.
- **Conversion formula:** all rates are per 1 USD, so `converted = amount × rate[to] ÷ rate[from]`, calculated with Prisma's `Decimal` type (no floating-point errors). Example: 100 EUR → USD = 100 × 1 ÷ 0.93337 = 107.14.
- **Rounding:** converted amounts are rounded half-up to 2 decimals. An amount that rounds to `0.00` (e.g. 0.01 INR into USD) is rejected.
- **No network inside DB transactions:** rates are fetched first, then the wallet is locked and the conversion applied, so a slow rate API never holds a database lock.

### Fraud detection and daily limits

Every deposit, withdrawal and outgoing transfer is checked before it is applied. All rules use USD, so they work the same for every wallet currency: each transaction stores its USD value (`amountUsd`) at the time it happened.

| Rule | Default | Action |
|------|---------|--------|
| `DAILY_LIMIT_EXCEEDED` | Total of deposits, withdrawals and transfers out above **$10,000 per UTC day** | Blocked (`403`) |
| `HIGH_VALUE_VELOCITY` | More than **3 transactions of $1,000+ within 10 minutes** | Blocked (`403`) |
| `RAPID_TRANSACTIONS` | More than **10 transactions within 60 seconds** (any size) | Blocked (`403`) |
| `LARGE_TRANSACTION` | A single transaction of **$5,000+** | Allowed, flagged for review |

All thresholds can be changed in `.env`.

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/wallet/limits` | Bearer token | Today's usage, remaining amount, reset time, and the active rules |
| GET | `/fraud/alerts` | Bearer token | Your alerts, newest first (`page`, `limit`) |

A blocked request returns `403` with a machine-readable `code` and details in `meta`:
```json
{
  "success": false,
  "code": "DAILY_LIMIT_EXCEEDED",
  "message": "Daily transaction limit of 10000.00 USD exceeded",
  "meta": { "limitUsd": "10000.00", "usedTodayUsd": "9000.00", "remainingTodayUsd": "1000.00", "attemptedUsd": "1500.00", "resetsAt": "2026-12-19T00:00:00.000Z" }
}
```
A flagged transaction succeeds normally, with `"isFlagged": true` and a `warnings` array in the response.

**How it works**
- **What counts:** deposits, withdrawals and transfers out, i.e. what the user starts. Incoming transfers and currency conversions never count, so nobody can block your account by sending you money.
- **Checked under the wallet lock:** rules run inside the same database transaction, after the wallet row is locked, so parallel requests can't slip past a limit. Tested with 20 simultaneous deposits of $900: exactly 11 succeed ($9,900) and 9 are blocked.
- **Every rule that fires is logged** in the `fraud_alerts` table. A BLOCKED request's database transaction is rolled back, so its alert is written separately afterwards and is never lost. FLAGGED alerts link to the transaction.
- **The day** is the UTC calendar day. `resetsAt` tells the client when the limit resets.

### Transactions

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/transactions/deposit` | Bearer token | Add funds to your wallet |
| POST | `/transactions/withdraw` | Bearer token | Withdraw funds |
| POST | `/transactions/transfer` | Bearer token | Send funds to another user by email |
| GET | `/transactions` | Bearer token | Transaction history (paged, filterable) |
| GET | `/transactions/:id` | Bearer token | One transaction |

**Amount rules:** a positive number (or numeric string) with at most 2 decimals, up to `1000000`. `description` is optional (max 255 chars).

```json
// POST /transactions/deposit and /transactions/withdraw
{ "amount": 500, "description": "Salary" }
{ "amount": 100, "currency": "EUR" }   // converted into your wallet currency

// POST /transactions/transfer
{ "recipientEmail": "bob@example.com", "amount": 50, "description": "Dinner" }
{ "recipientEmail": "bob@example.com", "amount": 10, "currency": "GBP" }   // each side converted to its own currency
```

Successful calls return `201` with the recorded `transaction` and your new `balance`. Errors: `400` validation failed, insufficient funds, transfer to yourself, or amount too small after conversion; `403` blocked by the daily limit or a fraud rule (see below); `404` recipient not found.

#### Transaction history: `GET /transactions`

| Query param | Values | Default |
|-------------|--------|---------|
| `page` | 1, 2, ... | `1` |
| `limit` | 1–100 | `20` |
| `type` | `CREDIT`, `DEBIT` | all |
| `category` | `DEPOSIT`, `WITHDRAWAL`, `TRANSFER_IN`, `TRANSFER_OUT`, `CURRENCY_CONVERSION` | all |
| `from`, `to` | date (`2026-12-01`) or date-time; both inclusive | none |
| `sort` | `asc`, `desc` | `desc` (newest first) |

Example: `GET /transactions?type=DEBIT&from=2026-12-01&to=2026-12-31&page=1&limit=10`

```json
{
  "success": true,
  "data": {
    "transactions": [
      {
        "id": "08cbb091-...",
        "type": "DEBIT",
        "category": "TRANSFER_OUT",
        "amount": "247.50",
        "currency": "USD",
        "balanceAfter": "500.00",
        "reference": "55a4a50d-...",
        "counterpartyWalletId": "2fdaad8e-...",
        "counterparty": { "name": "Bob", "email": "bob@example.com" },
        "description": "Dinner",
        "createdAt": "2026-12-18T10:11:44.872Z"
      }
    ],
    "summary": { "totalCredit": "1102.50", "totalDebit": "602.50" },
    "pagination": { "page": 1, "limit": 10, "total": 15, "totalPages": 2, "hasNextPage": true }
  }
}
```

- `summary` totals **all** transactions matching the filters, not just the current page.
- `GET /transactions/:id` returns `404` for a transaction that isn't yours, so other users' transaction ids can't be probed.

#### Transaction fields

| Field | Meaning |
|-------|---------|
| `type` | Direction: `CREDIT` (money in) or `DEBIT` (money out) |
| `category` | Reason: `DEPOSIT`, `WITHDRAWAL`, `TRANSFER_IN`, `TRANSFER_OUT`, `CURRENCY_CONVERSION` |
| `amount` | Always positive; direction comes from `type` |
| `balanceAfter` | Wallet balance right after this transaction (running balance) |
| `amountUsd` | USD value at the time of the transaction (used for limits and fraud rules) |
| `isFlagged` | `true` if allowed but flagged for review by a fraud rule |
| `reference` | Operation id. Both rows of a transfer share it |
| `originalAmount`, `originalCurrency`, `exchangeRate` | Set when the amount was converted; `null` otherwise |
| `counterparty` | The other user in a transfer; `null` for deposits and withdrawals |
| `createdAt` | Timestamp |

#### How money safety is handled
- **Atomic:** each operation runs in one database transaction. A transfer debits the sender, credits the recipient and writes both transaction records together, or does nothing.
- **No double spending:** the wallet row is locked (`SELECT ... FOR UPDATE`) before the balance is checked, so parallel requests can't both spend the same money. Tested with 10 simultaneous withdrawals of 50 from a balance of 250: exactly 5 succeed.
- **No deadlocks:** transfers lock both wallets in a fixed order, so A→B and B→A at the same time can't block each other.
- **Exact amounts:** stored as `DECIMAL(18,2)` and calculated with Decimal math, never floating point.
- **Database guards:** the balance can never be negative and transaction amounts must be positive (CHECK constraints).
- **Audit trail:** every balance change is a row in `transactions` with `balanceAfter`. A transfer's two rows share a `reference`.

## Rate limiting and throttling

Every `/api/v1` request goes through these, in order:

| Layer | Who it counts | Default | When exceeded |
|-------|---------------|---------|---------------|
| Hourly limit | Each user (by JWT), or each IP when not logged in | 1000 requests per hour | `429` |
| Per-minute limit | Same | 60 requests per minute | `429` |
| Throttling (slow-down) | Same | After 30 requests in a minute, each further request waits 250 ms longer than the last (max 3 s) | Delayed, not rejected |
| Login and register | Each IP | 20 attempts per 15 minutes | `429` |

`/health` and the Swagger docs are not limited.

**Why per user:** a logged-in user is identified by the user id in their token, not their IP. People sharing one network (an office, mobile carrier) don't share a limit, and one user can't get around it by changing networks. Requests without a valid token fall back to the IP address. IPv6 addresses are grouped by subnet so a client can't rotate through addresses.

**Headers on every API response:**

| Header | Meaning |
|--------|---------|
| `RateLimit-Limit` | Requests allowed per minute |
| `RateLimit-Remaining` | Requests left in the current minute |
| `RateLimit-Reset` | Seconds until the minute window resets |
| `Retry-After` | On `429` only: seconds to wait |
| `X-Throttle-Delay-Ms` | When throttled: how long the request was held back |

**`429` response:**
```json
{
  "success": false,
  "code": "RATE_LIMIT_EXCEEDED",
  "message": "Too many requests: limit is 60 per 1 minute. Try again in 42 seconds.",
  "meta": { "limiter": "perMinute", "scope": "user", "limit": 60, "window": "1 minute", "retryAfterSeconds": 42, "resetsAt": "2026-12-18T15:33:41.041Z" }
}
```

**Try it:** set `RATE_LIMIT_PER_MINUTE=5` and `THROTTLE_AFTER_PER_MINUTE=3` in `.env`, restart, and send **Get Balance** 6 times. Requests 4 and 5 are slowed down and the 6th returns `429`. A second user is unaffected.

**How it relates to fraud detection:** rate limiting counts *requests* to any endpoint and protects the server. The fraud rules count *money movements* and protect the account. Both apply.

## Postman

Import `docs/postman_collection.json`. It has folders for **Auth**, **Wallet**, **Transactions**, **Fraud & Limits**, **Currencies** and **Rate Limiting**.

- **Register** and **Login** save the token to the `token` collection variable, and every protected request uses it automatically.
- **History** saves the first transaction's id to `transactionId`, so **Get Transaction by ID** works right after.
- The base URL is the `baseUrl` collection variable (`http://localhost:3000/api/v1`). Change it if you use a different port.
- To transfer, change `recipientEmail` in the request body to another registered user.

## Project structure
```
src/
├── config/          # env, Prisma client, Swagger, currencies, limits
├── middlewares/     # auth, validate, errorHandler, rateLimiter
├── modules/
│   ├── auth/        # routes, controller, service, validation
│   ├── wallet/      # routes, controller, service, validation
│   ├── transaction/ # deposit, withdraw, transfer, history
│   ├── currency/    # supported currencies, exchange rates, conversion
│   └── fraud/       # limits and alerts endpoints
├── services/
│   └── fraud/       # fraud rules and daily limit checks
├── utils/           # ApiError, money formatting, shared validators
├── app.js           # Express app
└── server.js        # entry point
prisma/              # schema and migrations
docs/                # OpenAPI spec (swagger.yaml) and Postman collection
```

## Dependencies and external sources

Everything this project uses that was not written for it.

### Runtime packages (npm)

| Package | Used for |
|---------|----------|
| [express](https://expressjs.com) 5 | HTTP server and routing |
| [@prisma/client](https://www.prisma.io) 6 | Database access (also provides the `Decimal` type used for all money maths) |
| [bcryptjs](https://www.npmjs.com/package/bcryptjs) | Password hashing |
| [jsonwebtoken](https://www.npmjs.com/package/jsonwebtoken) | Creating and verifying JWTs |
| [zod](https://zod.dev) 4 | Request validation |
| [dotenv](https://www.npmjs.com/package/dotenv) | Loading `.env` into environment variables |
| [helmet](https://helmetjs.github.io) | Security-related HTTP headers |
| [cors](https://www.npmjs.com/package/cors) | Cross-origin requests |
| [morgan](https://www.npmjs.com/package/morgan) | Request logging in the console |
| [swagger-ui-express](https://www.npmjs.com/package/swagger-ui-express) | Serving the interactive docs at `/api-docs` |
| [yaml](https://www.npmjs.com/package/yaml) | Reading `docs/swagger.yaml` |
| [express-rate-limit](https://www.npmjs.com/package/express-rate-limit) | Per-minute, per-hour and login rate limits |
| [express-slow-down](https://www.npmjs.com/package/express-slow-down) | Throttling: delaying requests before the hard limit |

### Development packages

| Package | Used for |
|---------|----------|
| [prisma](https://www.prisma.io) (CLI) | Schema, migrations, client generation, Prisma Studio |
| [nodemon](https://nodemon.io) | Restarting the server on file changes (`npm run dev`) |

Exact versions are pinned in `package.json` and `package-lock.json`.

### Node.js built-ins (no package)

| Module | Used for |
|--------|----------|
| `fetch`, `AbortSignal.timeout` | Calling the exchange rate API with a 5-second timeout |
| `crypto.randomUUID` | Transaction `reference` ids |
| `fs`, `path` | Loading the Swagger spec |

### External services

| Service | Used for | Notes |
|---------|----------|-------|
| [open.er-api.com](https://open.er-api.com) (ExchangeRate-API's open endpoint) | Live exchange rates | Free, no API key. The only outside service the app calls at runtime. It supplies rates only; all conversion is done by this app. Rates update daily. Optional: with `EXCHANGE_RATE_PROVIDER=static` or when the API is unreachable, the app uses the built-in snapshot in `src/config/currencies.js` (taken from the same API on 2026-12-18). |

### Tools (not part of the running app)

| Tool | Used for |
|------|----------|
| [PostgreSQL](https://www.postgresql.org) | Database |
| [Postman](https://www.postman.com) | Manual API testing (collection in `docs/`) |
| [Swagger UI](https://swagger.io/tools/swagger-ui/) / OpenAPI 3.0 | API documentation format and viewer |
| [@apidevtools/swagger-cli](https://www.npmjs.com/package/@apidevtools/swagger-cli) | Checking that `docs/swagger.yaml` is a valid spec (`npx @apidevtools/swagger-cli validate docs/swagger.yaml`); not installed as a dependency |

## Assumptions and limitations

- **Deposits and withdrawals are simulated.** No bank or payment gateway is connected. Adding funds credits the wallet directly, and withdrawing debits it.
- **Transfers are internal.** Money can only be sent to another registered user, identified by email.
- **Every currency uses 2 decimal places,** including JPY, which normally has none, to keep storage and maths uniform.
- **Exchange rates are cached in memory** in the server process. Each server instance keeps its own cache, and it resets on restart.
- **Exchange rates update once a day** at the source, so they are indicative, not real-time market rates.
- **Per-transaction maximum** is `1000000` in the currency given, on top of the daily USD limit.
- **Fraud rules are fixed thresholds,** not machine learning or device and location checks. Blocked requests are logged but the account is not frozen; there is no admin role to review alerts yet.
- **Limits use the UTC day,** not the user's local time zone.
- **Existing transactions were given a USD value** by the fraud migration using the built-in rate snapshot, since the rates at their original time weren't stored.
- **JWTs are stateless.** There is no logout, token revocation or refresh token. A token is valid until it expires (`JWT_EXPIRES_IN`).
- **No automated test suite yet.** Each module was tested manually and with scripted HTTP calls, including the concurrency checks described above.
- **Rate limit counters are kept in memory** in the server process. With several server instances each keeps its own counts, and they reset on restart. A shared store such as Redis would be needed to run more than one instance.
- **Swagger UI is served before `helmet`** because helmet's Content Security Policy would block the Swagger UI assets. All API routes still get helmet's headers.
