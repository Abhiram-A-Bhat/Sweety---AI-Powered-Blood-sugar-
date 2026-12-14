const config = require('../config');
const ai = require('../ai/client');
const { parseReadingMessages, READING_DRAFT_SCHEMA } = require('../ai/prompts');
const { validateReadingInput } = require('../utils/readingValidation');
const { todayInZone } = require('../utils/dates');
const { validationError } = require('../utils/errors');

const MAX_TEXT = 200;

/**
 * Turns "142 after lunch yesterday" into a draft { date, slot, value } for
 * the reading form. Nothing is saved here: the person checks the draft and
 * presses Save, which runs every normal rule. Rule problems in the draft are
 * returned alongside it so the form can show them.
 */
async function parseReading(rawText) {
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) throw validationError('Please type a reading.', 'text');
  if (text.length > MAX_TEXT) throw validationError(`Please type up to ${MAX_TEXT} characters.`, 'text');

  const today = todayInZone(config.timezone);
  const message = await ai.complete({
    messages: parseReadingMessages(text, today),
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'reading_draft', strict: true, schema: READING_DRAFT_SCHEMA },
    },
  });

  let parsed;
  try {
    parsed = JSON.parse(message.content);
  } catch {
    throw ai.errors.unavailable();
  }
  const draft = { date: parsed?.date ?? null, slot: parsed?.slot ?? null, value: parsed?.value ?? null };
  if (draft.date === null && draft.slot === null && draft.value === null) {
    throw validationError('I couldn\'t find a reading in that. Try something like "142 after lunch today".', 'text');
  }

  const found = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== null));
  const { errors } = validateReadingInput(found, { partial: true, today });
  return { draft, errors };
}

module.exports = { parseReading };
