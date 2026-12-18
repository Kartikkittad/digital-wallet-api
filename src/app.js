const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const { nodeEnv, trustProxy } = require('./config/env');
const { apiRateLimit } = require('./middlewares/rateLimiter');
const authRoutes = require('./modules/auth/auth.routes');
const walletRoutes = require('./modules/wallet/wallet.routes');
const transactionRoutes = require('./modules/transaction/transaction.routes');
const currencyRoutes = require('./modules/currency/currency.routes');
const fraudRoutes = require('./modules/fraud/fraud.routes');
const { notFound, errorHandler } = require('./middlewares/errorHandler');

const app = express();

app.set('trust proxy', trustProxy);

app.get('/api-docs.json', (req, res) => res.json(swaggerSpec));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { customSiteTitle: 'Digital Wallet API Docs' }));

app.use(helmet());
app.use(
  cors({
    exposedHeaders: ['RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After', 'X-Throttle-Delay-Ms'],
  }),
);
app.use(express.json({ limit: '10kb' }));
if (nodeEnv !== 'test') app.use(morgan('dev'));

app.get('/health', (req, res) => res.json({ success: true, status: 'ok' }));

app.use('/api/v1', apiRateLimit);

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/wallet', walletRoutes);
app.use('/api/v1/transactions', transactionRoutes);
app.use('/api/v1/currencies', currencyRoutes);
app.use('/api/v1/fraud', fraudRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
