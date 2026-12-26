const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];
function dateToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function validateReading(body) {
  if (body.value === '' || body.value === undefined || body.value === null) return 'Please enter a glucose value.';
  if (!Number.isInteger(Number(body.value)) || Number(body.value) < 40 || Number(body.value) > 600) return 'Value must be between 40 and 600 mg/dl.';
  if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date) || body.date > dateToday()) return 'Date cannot be in the future.';
  const parsed = new Date(`${body.date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== body.date) return 'Please enter a valid date.';
  if (!slots.includes(body.slot)) return 'Please choose a valid time slot.';
  return null;
}
module.exports = { slots, validateReading, dateToday };
