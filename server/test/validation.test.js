const test = require('node:test');
const assert = require('node:assert/strict');
const { validateReading, slots, dateToday } = require('../src/validation');

test('accepts valid whole-number reading and each supported slot', () => {
  for (const slot of slots) assert.equal(validateReading({ date: dateToday(), slot, value: 110 }), null);
});

test('requires a value and restricts glucose range to whole mg/dl', () => {
  assert.equal(validateReading({ date: dateToday(), slot: slots[0], value: '' }), 'Please enter a glucose value.');
  assert.equal(validateReading({ date: dateToday(), slot: slots[0], value: 39 }), 'Value must be between 40 and 600 mg/dl.');
  assert.equal(validateReading({ date: dateToday(), slot: slots[0], value: 600.5 }), 'Value must be between 40 and 600 mg/dl.');
});

test('rejects future and invalid calendar dates', () => {
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const date = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth()+1).padStart(2,'0')}-${String(tomorrow.getDate()).padStart(2,'0')}`;
  assert.equal(validateReading({ date, slot: slots[0], value: 100 }), 'Date cannot be in the future.');
  assert.equal(validateReading({ date: '2026-02-30', slot: slots[0], value: 100 }), 'Please enter a valid date.');
});

test('rejects unsupported time slots', () => {
  assert.equal(validateReading({ date: dateToday(), slot: 'Midnight', value: 100 }), 'Please choose a valid time slot.');
});
