const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createApp } = require('../src/app');

async function withServer(pool, run) {
  const secret = 'test-secret';
  const server = createApp(pool, secret).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const token = jwt.sign({ id: 7, name: 'Test User' }, secret);
  try {
    await run(`http://127.0.0.1:${server.address().port}`, token);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('GET /api/readings defaults to 20 items and returns pagination metadata', async () => {
  const queries = [];
  const pool = {
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.startsWith('SELECT COUNT(*)')) return { rows: [{ total: '45' }] };
      return { rows: [{ id: 1, reading_date: '2026-12-29', slot: 'Morning (fasting)', value: 110 }] };
    }
  };

  await withServer(pool, async (base, token) => {
    const response = await fetch(`${base}/api/readings`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      readings: [{ id: 1, reading_date: '2026-12-29', slot: 'Morning (fasting)', value: 110 }],
      page: 1,
      limit: 20,
      total: 45,
      totalPages: 3
    });
  });
  assert.deepEqual(queries[0].params, [7]);
  assert.deepEqual(queries[1].params, [7, 20, 0]);
});

test('GET /api/readings uses the requested page and limit', async () => {
  const queries = [];
  const pool = {
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.startsWith('SELECT COUNT(*)')) return { rows: [{ total: '5' }] };
      return { rows: [] };
    }
  };

  await withServer(pool, async (base, token) => {
    const response = await fetch(`${base}/api/readings?page=2&limit=2`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { readings: [], page: 2, limit: 2, total: 5, totalPages: 3 });
  });
  assert.deepEqual(queries[1].params, [7, 2, 2]);
});

test('GET /api/readings rejects invalid pagination parameters', async () => {
  const pool = { query: async () => assert.fail('Invalid pagination must not query the database.') };
  await withServer(pool, async (base, token) => {
    for (const [query, message] of [
      ['?page=0', 'Page must be a positive whole number.'],
      ['?page=1.5', 'Page must be a positive whole number.'],
      ['?limit=101', 'Limit must be a whole number between 1 and 100.']
    ]) {
      const response = await fetch(`${base}/api/readings${query}`, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), { error: message });
    }
  });
});
