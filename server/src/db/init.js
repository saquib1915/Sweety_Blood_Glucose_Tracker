require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
async function init() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try { await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')); console.log('Database schema ready.'); }
  finally { await pool.end(); }
}
init().catch((error) => { console.error(error.message); process.exit(1); });
