require('dotenv').config();
const { Pool } = require('pg');
const IORedis = require('ioredis');
const { createApp } = require('./app');
const { createReminderQueue } = require('./queue');
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required. Copy .env.example to .env and set a secret.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let redis = null;
if (process.env.REDIS_URL) {
  redis = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, retryStrategy: times => Math.min(times * 500, 5000) });
  redis.on('error', error => console.error('Redis unavailable; cache will bypass when possible:', error.message));
}
const { queue, connection } = createReminderQueue(process.env.REDIS_URL);
const app = createApp(pool, process.env.JWT_SECRET, redis, queue);
const port = Number(process.env.PORT || 4000);
const server = app.listen(port, '0.0.0.0', () => console.log(`Sweety API listening on port ${port}`));
async function shutdown() {
  server.close();
  if (queue) await queue.close();
  if (connection) await connection.quit();
  if (redis) await redis.quit();
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
