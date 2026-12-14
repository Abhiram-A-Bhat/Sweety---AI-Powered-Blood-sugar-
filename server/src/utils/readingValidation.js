const config = require('../config');
const { SLOT_KEYS } = require('./slots');
const { isValidDateString, todayInZone } = require('./dates');

// The exact messages from the assignment brief. The client shows the same text.
const MESSAGES = {
  valueRequired: 'Please enter a glucose value.',
  valueRange: 'Value must be between 40 and 600 mg/dl.',
  // "an After lunch" / "a Morning (fasting)"
  slotTaken: (slotLabel) =>
    `You already have ${/^[aeiou]/i.test(slotLabel) ? 'an' : 'a'} ${slotLabel} reading for this date.`,
  maxPerDay: 'You can add only 4 readings per day.',
  futureDate: 'Date cannot be in the future.',
  dateRequired: 'Please choose a date.',
  dateInvalid: 'Please enter a valid date (YYYY-MM-DD).',
  slotRequired: 'Please choose a time slot.',
  slotInvalid: 'Please choose a valid time slot.',
  noteTooLong: 'Note can be at most 500 characters.',
  noteNotText: 'Note must be text.',
};

/**
 * Checks the shape of a reading (field-level rules). Rules that need the
 * database — one per slot and four per day — are checked in readingService.
 * Returns { errors, value } where errors maps field -> message.
 */
function validateReadingInput(body, { partial = false, today = todayInZone(config.timezone) } = {}) {
  const errors = {};
  const value = {};
  const input = body || {};

  // Date
  if (!partial || input.date !== undefined) {
    if (input.date === undefined || input.date === null || input.date === '') {
      errors.date = MESSAGES.dateRequired;
    } else if (!isValidDateString(input.date)) {
      errors.date = MESSAGES.dateInvalid;
    } else if (input.date > today) {
      errors.date = MESSAGES.futureDate;
    } else {
      value.date = input.date;
    }
  }

  // Slot
  if (!partial || input.slot !== undefined) {
    if (!input.slot) errors.slot = MESSAGES.slotRequired;
    else if (!SLOT_KEYS.includes(input.slot)) errors.slot = MESSAGES.slotInvalid;
    else value.slot = input.slot;
  }

  // Value: required, whole number, 40–600. Numeric strings such as "120" are accepted.
  if (!partial || input.value !== undefined) {
    const raw = typeof input.value === 'string' ? input.value.trim() : input.value;
    if (raw === undefined || raw === null || raw === '') {
      errors.value = MESSAGES.valueRequired;
    } else {
      const isNumericText = typeof raw === 'string' && /^-?\d+(\.\d+)?$/.test(raw);
      const num = typeof raw === 'number' ? raw : isNumericText ? Number(raw) : NaN;
      if (!Number.isInteger(num) || num < 40 || num > 600) errors.value = MESSAGES.valueRange;
      else value.value = num;
    }
  }

  // Optional note. null or blank clears it; leaving it out keeps it.
  if (input.note === null) {
    value.note = null;
  } else if (input.note !== undefined) {
    if (typeof input.note !== 'string') errors.note = MESSAGES.noteNotText;
    else if (input.note.length > 500) errors.note = MESSAGES.noteTooLong;
    else value.note = input.note.trim() || null;
  }

  return { errors, value };
}

module.exports = { MESSAGES, validateReadingInput };
