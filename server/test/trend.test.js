const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createApp } = require('../src/app');

async function request(pool, path) {
  const secret = 'trend-test-secret';
  const server = createApp(pool, secret).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const token = jwt.sign({ id: 17, name: 'Trend User' }, secret);
  try {
    return await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('monthly trend accepts a valid YYYY-MM month and queries the user data', async () => {
  let params;
  const pool = { query: async (_sql, values) => { params = values; return { rows: [{ date: '2026-12-01', average: 112, lowest: 100, highest: 125, count: 2 }] }; } };
  const response = await request(pool, '/api/readings/trend?month=2026-12');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { month: '2026-12', days: [{ date: '2026-12-01', average: 112, lowest: 100, highest: 125, count: 2 }] });
  assert.deepEqual(params, [17, '2026-12']);
});

test('monthly trend rejects malformed or out-of-range months without querying', async () => {
  const pool = { query: async () => assert.fail('Invalid month must not query the database.') };
  for (const month of ['2026-00', '2026-13', '2026-1', 'not-a-month']) {
    const response = await request(pool, `/api/readings/trend?month=${month}`);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Month must use YYYY-MM format.' });
  }
});
