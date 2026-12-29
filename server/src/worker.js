require('dotenv').config();
const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const nodemailer = require('nodemailer');
const { Pool } = require('pg');

if (!process.env.REDIS_URL) throw new Error('REDIS_URL is required for the reminder worker.');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for the reminder worker.');
const connection = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const mailer = process.env.SMTP_HOST ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
}) : null;

const worker = new Worker('sweety-reminders', async job => {
  const { rows } = await pool.query(
    'SELECT u.name,u.email,r.local_time,r.timezone FROM users u JOIN user_reminders r ON r.user_id=u.id WHERE u.id=$1 AND r.enabled=true',
    [job.data.userId]
  );
  if (!rows[0]) return { skipped: true };
  if (!mailer || !process.env.REMINDER_FROM) {
    console.warn(`Reminder due for ${rows[0].email}; configure SMTP_HOST and REMINDER_FROM to deliver email.`);
    return { delivered: false, reason: 'smtp-not-configured' };
  }
  await mailer.sendMail({
    from: process.env.REMINDER_FROM,
    to: rows[0].email,
    subject: 'A gentle reminder from Sweety',
    text: `Hi ${rows[0].name}, this is your daily reminder to record your glucose reading in Sweety. Take care!`
  });
  return { delivered: true };
}, { connection, concurrency: 5 });

worker.on('completed', job => console.log('Reminder job completed:', job.id));
worker.on('failed', (job, error) => console.error('Reminder job failed:', job?.id, error.message));
async function shutdown() {
  await worker.close();
  await pool.end();
  await connection.quit();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
