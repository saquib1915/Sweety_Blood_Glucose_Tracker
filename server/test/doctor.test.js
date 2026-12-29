const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createApp } = require('../src/app');

async function request(pool, token, path) {
  const server = createApp(pool, 'doctor-test-secret').listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    return await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('patients cannot use doctor endpoints', async () => {
  const pool = { query: async () => ({ rows: [{ role: 'patient' }] }) };
  const token = jwt.sign({ id: 9 }, 'doctor-test-secret');
  const response = await request(pool, token, '/api/doctor/patients');
  assert.equal(response.status, 403);
});

test('doctor can list only assigned patients', async () => {
  const pool = { query: async sql => {
    if (sql.includes('SELECT role')) return { rows: [{ role: 'doctor' }] };
    return { rows: [{ id: 12, name: 'Demo Patient', email: 'patient@example.test' }] };
  }};
  const token = jwt.sign({ id: 3 }, 'doctor-test-secret');
  const response = await request(pool, token, '/api/doctor/patients');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    patients: [{ id: 12, name: 'Demo Patient', email: 'patient@example.test' }]
  });
});
