// The four reading slots. Keys are stored in the database; labels are shown to users.
const SLOTS = [
  { key: 'morning_fasting', label: 'Morning (fasting)', order: 1, meal: 'fasting' },
  { key: 'after_breakfast', label: 'After breakfast', order: 2, meal: 'post_meal' },
  { key: 'after_lunch', label: 'After lunch', order: 3, meal: 'post_meal' },
  { key: 'after_dinner', label: 'After dinner', order: 4, meal: 'post_meal' },
];

const SLOT_KEYS = SLOTS.map((s) => s.key);
const MAX_READINGS_PER_DAY = 4;

function slotLabel(key) {
  const slot = SLOTS.find((s) => s.key === key);
  return slot ? slot.label : key;
}

/**
 * Classifies a reading against common adult targets (American Diabetes
 * Association): below 70 is low; fasting 80–130 and after meals under 180
 * are in target. Shown as a helpful hint only, not as medical advice.
 */
function classify(value, slotKey) {
  if (value < 70) return 'low';
  const slot = SLOTS.find((s) => s.key === slotKey);
  if (slot && slot.meal === 'fasting') {
    if (value < 80) return 'below_target';
    return value <= 130 ? 'in_target' : 'high';
  }
  return value < 180 ? 'in_target' : 'high';
}

module.exports = { SLOTS, SLOT_KEYS, MAX_READINGS_PER_DAY, slotLabel, classify };
