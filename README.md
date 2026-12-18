# Digital Wallet API

A mini digital wallet REST API built with **Node.js, Express 5, PostgreSQL and Prisma**.

> Work in progress. Built one module at a time.

| # | Module | Status |
|---|--------|--------|
| 1 | User registration & authentication (JWT) | ✅ Done |
| 2 | Wallet management | ✅ Done |
| 3 | Fund transactions (add, transfer, withdraw) | ✅ Done |
| 4 | Transaction history | ✅ Done |
| F1 | Multi-currency support | ⏳ Next |
| F2 | Fraud detection & daily limits | ⏳ |
| F3 | Rate limiting & throttling | ⏳ |

## Tech stack

- **Express 5**: async errors are passed to the error handler automatically
- **Prisma 6** with **PostgreSQL**
- **jsonwebtoken** for JWT auth, **bcryptjs** for password hashing
- **zod** for request validation
- **helmet**, **cors**, **morgan**

## Getting started

### 1. Prerequisites
- Node.js 18 or newer
- PostgreSQL installed locally

### 2. Install
```bash
npm install
```

### 3. Configure environment
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```
| Variable | Description |
|----------|-------------|
| `PORT` | Port the API listens on (default `3000`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used to sign JWTs |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1d`, `12h` |
| `BCRYPT_SALT_ROUNDS` | bcrypt cost factor (default `10`) |

### 4. Create the database tables
```bash
npm run db:migrate
```
(Prisma creates the `digital_wallet` database if it does not exist.)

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
{ "name": "Alice", "email": "alice@example.com", "password": "secret123" }
```
Rules: name 2–100 chars; valid email (stored lowercase); password 8–72 chars with at least one letter and one number.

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

Every user gets exactly one wallet, created automatically in the same database transaction as their account (the database also enforces one wallet per user). New wallets start at `0.00` in `USD`. Amounts are returned as strings with 2 decimals so no precision is lost.

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/wallet` | Bearer token | Get the user's wallet |
| GET | `/wallet/balance` | Bearer token | Get the current balance |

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

// POST /transactions/transfer
{ "recipientEmail": "bob@example.com", "amount": 50, "description": "Dinner" }
```

Successful calls return `201` with the recorded `transaction` and your new `balance`. Errors: `400` validation failed, insufficient funds, or transfer to yourself; `404` recipient not found.

#### Transaction history: `GET /transactions`

| Query param | Values | Default |
|-------------|--------|---------|
| `page` | 1, 2, ... | `1` |
| `limit` | 1–100 | `20` |
| `type` | `CREDIT`, `DEBIT` | all |
| `category` | `DEPOSIT`, `WITHDRAWAL`, `TRANSFER_IN`, `TRANSFER_OUT` | all |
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
| `category` | Reason: `DEPOSIT`, `WITHDRAWAL`, `TRANSFER_IN`, `TRANSFER_OUT` |
| `amount` | Always positive; direction comes from `type` |
| `balanceAfter` | Wallet balance right after this transaction (running balance) |
| `reference` | Operation id. Both rows of a transfer share it |
| `counterparty` | The other user in a transfer; `null` for deposits and withdrawals |
| `createdAt` | Timestamp |

#### How money safety is handled
- **Atomic:** each operation runs in one database transaction. A transfer debits the sender, credits the recipient and writes both transaction records together, or does nothing.
- **No double spending:** the wallet row is locked (`SELECT ... FOR UPDATE`) before the balance is checked, so parallel requests can't both spend the same money. Tested with 10 simultaneous withdrawals of 50 from a balance of 250: exactly 5 succeed.
- **No deadlocks:** transfers lock both wallets in a fixed order, so A→B and B→A at the same time can't block each other.
- **Exact amounts:** stored as `DECIMAL(18,2)` and calculated with Decimal math, never floating point.
- **Database guards:** the balance can never be negative and transaction amounts must be positive (CHECK constraints).
- **Audit trail:** every balance change is a row in `transactions` with `balanceAfter`. A transfer's two rows share a `reference`.

## Postman

Import `docs/postman_collection.json`. The **Login** and **Register** requests save the token to a collection variable automatically, so **Me** works right after.

## Project structure
```
src/
├── config/          # env loading, Prisma client, Swagger setup
├── middlewares/     # auth, validate, errorHandler
├── modules/
│   ├── auth/        # routes, controller, service, validation
│   ├── wallet/      # routes, controller, service
│   └── transaction/ # deposit, withdraw, transfer, history
├── utils/           # ApiError, money formatting
├── app.js           # Express app
└── server.js        # entry point
prisma/              # schema and migrations
docs/                # OpenAPI spec (swagger.yaml) and Postman collection
```
