const { Queue } = require('bullmq');
const IORedis = require('ioredis');
function createReminderQueue(redisUrl) {
  if (!redisUrl) return { queue: null, connection: null };
  const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue('sweety-reminders', { connection });
  return { queue, connection };
}
module.exports = { createReminderQueue };
