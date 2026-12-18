const app = require('./app');
const { port } = require('./config/env');
const prisma = require('./config/db');

const start = async () => {
  await prisma.$connect();
  const server = app.listen(port, () => {
    console.log(`Digital Wallet API running on http://localhost:${port}`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
