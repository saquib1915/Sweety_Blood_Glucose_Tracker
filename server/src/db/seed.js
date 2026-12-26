require('dotenv').config();
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const { dateToday } = require('../validation');
async function seed() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const email = process.env.DEMO_EMAIL || 'demo@sweety.local';
  const password = process.env.DEMO_PASSWORD || 'SweetyDemo123!';
  try {
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(`INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3)
      ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,password_hash=EXCLUDED.password_hash RETURNING id`, ['Sweety Demo', email, hash]);
    const userId = rows[0].id;
    const date = dateToday();
    const sample = [['Morning (fasting)', 108], ['After breakfast', 142], ['After lunch', 126]];
    for (const [slot, value] of sample) await pool.query(`INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,reading_date,slot) DO UPDATE SET value=EXCLUDED.value`, [userId, date, slot, value]);
    console.log(`Demo login: ${email} / ${password}`);
  } finally { await pool.end(); }
}
seed().catch((error) => { console.error(error.message); process.exit(1); });
