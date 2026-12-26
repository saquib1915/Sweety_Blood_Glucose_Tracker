require('dotenv').config();
const { Pool } = require('pg');
const { createApp } = require('./app');
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required. Copy .env.example to .env and set a secret.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = createApp(pool, process.env.JWT_SECRET);
const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`Sweety API listening on http://localhost:${port}`));
