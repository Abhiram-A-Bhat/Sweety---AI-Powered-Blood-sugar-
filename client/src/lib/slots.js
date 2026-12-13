// Mirrors server/src/utils/slots.js and readingValidation.js so the form can
// show the same messages before the request is sent. The server still checks
// everything, because the client can be bypassed.

export const SLOTS = [
  { key: 'morning_fasting', label: 'Morning (fasting)', short: 'Fasting' },
  { key: 'after_breakfast', label: 'After breakfast', short: 'Breakfast' },
  { key: 'after_lunch', label: 'After lunch', short: 'Lunch' },
  { key: 'after_dinner', label: 'After dinner', short: 'Dinner' },
];

export const slotLabel = (key) => SLOTS.find((s) => s.key === key)?.label ?? key;

export const MESSAGES = {
  valueRequired: 'Please enter a glucose value.',
  valueRange: 'Value must be between 40 and 600 mg/dl.',
  slotTaken: (label) => `You already have ${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label} reading for this date.`,
  maxPerDay: 'You can add only 4 readings per day.',
  futureDate: 'Date cannot be in the future.',
  dateRequired: 'Please choose a date.',
  slotRequired: 'Please choose a time slot.',
};

export const STATUS = {
  low: { label: 'Low', hint: 'Below 70 mg/dl' },
  below_target: { label: 'Below target', hint: 'Fasting below 80 mg/dl' },
  in_target: { label: 'In target', hint: 'Fasting 80–130, after meals under 180' },
  high: { label: 'High', hint: 'Above target' },
};

/** Today's date in the browser's time zone as YYYY-MM-DD. */
export function todayLocal(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Field checks the browser can do on its own.
 * `existing` is the list of readings already saved for the chosen date
 * (excluding the one being edited), used for the slot and 4-per-day rules.
 */
export function validateReading({ date, slot, value }, { today = todayLocal(), existing = [] } = {}) {
  const errors = {};
  if (!date) errors.date = MESSAGES.dateRequired;
  else if (date > today) errors.date = MESSAGES.futureDate;

  if (!slot) errors.slot = MESSAGES.slotRequired;

  const raw = String(value ?? '').trim();
  if (raw === '') errors.value = MESSAGES.valueRequired;
  else if (!/^\d+$/.test(raw) || Number(raw) < 40 || Number(raw) > 600) errors.value = MESSAGES.valueRange;

  if (!errors.date && !errors.slot) {
    if (existing.length >= 4) errors.form = MESSAGES.maxPerDay;
    else if (existing.some((r) => r.slot === slot)) errors.slot = MESSAGES.slotTaken(slotLabel(slot));
  }
  return errors;
}

export function formatDate(iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', opts);
}
