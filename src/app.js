const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const { nodeEnv } = require('./config/env');
const authRoutes = require('./modules/auth/auth.routes');
const { notFound, errorHandler } = require('./middlewares/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10kb' }));
if (nodeEnv !== 'test') app.use(morgan('dev'));

app.get('/health', (req, res) => res.json({ success: true, status: 'ok' }));

app.use('/api/v1/auth', authRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
