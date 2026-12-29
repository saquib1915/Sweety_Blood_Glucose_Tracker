const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { slots, validateReading, dateToday } = require('./validation');
function createApp(pool, secret = 'test-secret') {
  const app = express();
  app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
  app.use(express.json());
  app.use(express.static(require('node:path').join(__dirname, '../../client/dist')));
  const fail = (res, status, message) => res.status(status).json({ error: message });
  const auth = (req, res, next) => {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    try { req.user = jwt.verify(token, secret); next(); }
    catch { fail(res, 401, 'Please log in to continue.'); }
  };
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const { name, email, password } = req.body || {};
      if (!name?.trim() || !email?.trim() || !password) return fail(res, 400, 'Name, email and password are required.');
      if (password.length < 8) return fail(res, 400, 'Password must be at least 8 characters.');
      const hash = await bcrypt.hash(password, 12);
      const { rows } = await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,lower($2),$3) RETURNING id,name,email', [name.trim(), email.trim(), hash]);
      const user = rows[0];
      res.status(201).json({ user, token: jwt.sign({ id: user.id, name: user.name }, secret, { expiresIn: '7d' }) });
    } catch (error) { if (error.code === '23505') return fail(res, 409, 'An account with this email already exists.'); next(error); }
  });
  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      const { rows } = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=lower($1)', [email || '']);
      if (!rows[0] || !await bcrypt.compare(password || '', rows[0].password_hash)) return fail(res, 401, 'Email or password is incorrect.');
      const user = { id: rows[0].id, name: rows[0].name, email: rows[0].email };
      res.json({ user, token: jwt.sign({ id: user.id, name: user.name }, secret, { expiresIn: '7d' }) });
    } catch (error) { next(error); }
  });
  app.get('/api/readings', auth, async (req, res, next) => {
    try {
      const parsePositiveInteger = (value, fallback) => {
        if (value === undefined) return fallback;
        if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
        const parsed = Number(value);
        return Number.isSafeInteger(parsed) ? parsed : null;
      };
      const page = parsePositiveInteger(req.query.page, 1);
      const limit = parsePositiveInteger(req.query.limit, 20);
      if (page === null) return fail(res, 400, 'Page must be a positive whole number.');
      if (limit === null || limit > 100) return fail(res, 400, 'Limit must be a whole number between 1 and 100.');
      const offset = (page - 1) * limit;
      if (!Number.isSafeInteger(offset)) return fail(res, 400, 'Page is too large.');
      const { rows: countRows } = await pool.query('SELECT COUNT(*) AS total FROM readings WHERE user_id=$1', [req.user.id]);
      const { rows } = await pool.query("SELECT id,to_char(reading_date,'YYYY-MM-DD') AS reading_date,slot,value FROM readings WHERE user_id=$1 ORDER BY reading_date DESC, slot ASC LIMIT $2 OFFSET $3", [req.user.id, limit, offset]);
      const total = Number(countRows[0].total);
      res.json({ readings: rows, page, limit, total, totalPages: Math.ceil(total / limit) });
    } catch (error) { next(error); }
  });
  app.post('/api/readings', auth, async (req, res, next) => {
    try {
      const error = validateReading(req.body || {}); if (error) return fail(res, 400, error);
      const { date, slot, value } = req.body;
      const { rows: existing } = await pool.query('SELECT slot FROM readings WHERE user_id=$1 AND reading_date=$2', [req.user.id, date]);
      if (existing.some((r) => r.slot === slot)) return fail(res, 409, `You already have an ${slot} reading for this date.`);
      if (existing.length >= 4) return fail(res, 409, 'You can add only 4 readings per day.');
      const { rows } = await pool.query("INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4) RETURNING id,to_char(reading_date,'YYYY-MM-DD') AS reading_date,slot,value", [req.user.id, date, slot, Number(value)]);
      res.status(201).json({ reading: rows[0] });
    } catch (error) { if (error.code === '23505') return fail(res, 409, `You already have an ${req.body?.slot} reading for this date.`); next(error); }
  });
  app.put('/api/readings/:id', auth, async (req, res, next) => {
    try {
      const error = validateReading(req.body || {}); if (error) return fail(res, 400, error);
      const { date, slot, value } = req.body;
      const { rows: existing } = await pool.query('SELECT id,slot FROM readings WHERE user_id=$1 AND reading_date=$2', [req.user.id, date]);
      if (existing.some((r) => r.id !== Number(req.params.id) && r.slot === slot)) return fail(res, 409, `You already have an ${slot} reading for this date.`);
      if (existing.filter((r) => r.id !== Number(req.params.id)).length >= 4) return fail(res, 409, 'You can add only 4 readings per day.');
      const { rows } = await pool.query("UPDATE readings SET reading_date=$1,slot=$2,value=$3 WHERE id=$4 AND user_id=$5 RETURNING id,to_char(reading_date,'YYYY-MM-DD') AS reading_date,slot,value", [date, slot, Number(value), req.params.id, req.user.id]);
      if (!rows[0]) return fail(res, 404, 'Reading not found.');
      res.json({ reading: rows[0] });
    } catch (error) { if (error.code === '23505') return fail(res, 409, `You already have an ${req.body?.slot} reading for this date.`); next(error); }
  });
  app.delete('/api/readings/:id', auth, async (req, res, next) => {
    try {
      const result = await pool.query('DELETE FROM readings WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
      if (!result.rowCount) return fail(res, 404, 'Reading not found.');
      res.status(204).end();
    } catch (error) { next(error); }
  });
  app.get('/api/reports', auth, async (req, res, next) => {
    try {
      const { date } = req.query;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || date > dateToday()) return fail(res, 400, 'Choose a valid date that is not in the future.');
      const d = new Date(`${date}T00:00:00Z`);
      const start = (day) => `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, '0')}-${String(day.getUTCDate()).padStart(2, '0')}`;
      const monthStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
      const previousStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
      const previousEnd = start(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)));
      const { rows } = await pool.query("SELECT id,to_char(reading_date,'YYYY-MM-DD') AS reading_date,slot,value FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 ORDER BY reading_date,slot", [req.user.id, start(previousStart), date]);
      const aggregate = (list) => list.length ? { highest: Math.max(...list.map(x => x.value)), lowest: Math.min(...list.map(x => x.value)), average: Math.round(list.reduce((n, x) => n + x.value, 0) / list.length * 10) / 10, count: list.length } : { highest: null, lowest: null, average: null, count: 0 };
      const daily = rows.filter(x => String(x.reading_date).slice(0, 10) === date);
      const mtd = rows.filter(x => String(x.reading_date).slice(0, 10) >= start(monthStart));
      const previous = rows.filter(x => String(x.reading_date).slice(0, 10) >= start(previousStart) && String(x.reading_date).slice(0, 10) <= previousEnd);
      res.json({ daily: { ...aggregate(daily), readings: daily }, monthToDate: aggregate(mtd), previousMonth: aggregate(previous), ranges: { daily: [date, date], monthToDate: [start(monthStart), date], previousMonth: [start(previousStart), previousEnd] } });
    } catch (error) { next(error); }
  });
  app.get('/api/readings/trend', auth, async (req, res, next) => {
    try {
      const month = req.query.month;
      if (!/^\\d{4}-\\d{2}$/.test(month || '')) return fail(res, 400, 'Month must use YYYY-MM format.');
      const { rows } = await pool.query(
        "SELECT to_char(reading_date,'YYYY-MM-DD') AS date, ROUND(AVG(value),1) AS average, MIN(value) AS lowest, MAX(value) AS highest, COUNT(*)::int AS count FROM readings WHERE user_id=$1 AND reading_date >= ($2 || '-01')::date AND reading_date < (($2 || '-01')::date + interval '1 month') GROUP BY reading_date ORDER BY reading_date",
        [req.user.id, month]
      );
      res.json({ month, days: rows });
    } catch (error) { next(error); }
  });
  // Doctors can only inspect patients explicitly assigned to their account.
  app.get('/api/doctor/patients', auth, async (req, res, next) => {
    try {
      const { rows: roleRows } = await pool.query('SELECT role FROM users WHERE id=$1', [req.user.id]);
      if (roleRows[0]?.role !== 'doctor') return fail(res, 403, 'Doctor access required.');
      const { rows } = await pool.query(
        'SELECT u.id, u.name, u.email FROM doctor_patients dp JOIN users u ON u.id=dp.patient_id WHERE dp.doctor_id=$1 ORDER BY u.name',
        [req.user.id]
      );
      res.json({ patients: rows });
    } catch (error) { next(error); }
  });
  app.get('/api/doctor/patients/:patientId/readings', auth, async (req, res, next) => {
    try {
      const { rows: roleRows } = await pool.query('SELECT role FROM users WHERE id=$1', [req.user.id]);
      if (roleRows[0]?.role !== 'doctor') return fail(res, 403, 'Doctor access required.');
      const patientId = Number(req.params.patientId);
      if (!Number.isSafeInteger(patientId) || patientId < 1) return fail(res, 400, 'Invalid patient ID.');
      const { rows: assignment } = await pool.query(
        'SELECT 1 FROM doctor_patients WHERE doctor_id=$1 AND patient_id=$2',
        [req.user.id, patientId]
      );
      if (!assignment.length) return fail(res, 404, 'Assigned patient not found.');
      const { rows } = await pool.query(
        "SELECT id,to_char(reading_date,'YYYY-MM-DD') AS reading_date,slot,value FROM readings WHERE user_id=$1 ORDER BY reading_date DESC, slot ASC LIMIT 500",
        [patientId]
      );
      res.json({ readings: rows });
    } catch (error) { next(error); }
  });
  app.use((error, _req, res, _next) => { console.error(error); res.status(500).json({ error: 'Something went wrong. Please try again.' }); });
  return app;
}
module.exports = { createApp };
