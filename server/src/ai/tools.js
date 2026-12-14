const config = require('../config');
const readingService = require('../services/readingService');
const reportService = require('../services/reportService');
const memoryService = require('../services/memoryService');
const { SLOT_KEYS } = require('../utils/slots');
const { AppError } = require('../utils/errors');
const { todayInZone, addDays } = require('../utils/dates');

/**
 * The tools Ask Sweety can call. None of them takes a user id: every one
 * runs for the signed-in user only, so the model can never reach another
 * person's data. None of them can change readings.
 */

const fn = (name, description, properties, required = []) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: { type: 'object', properties, required, additionalProperties: false },
  },
});

const TOOL_DEFINITIONS = [
  fn(
    'get_readings',
    "Look up the person's glucose readings, newest first (at most 60). Defaults to the last 14 days. At most 92 days at a time.",
    {
      from: { type: 'string', description: 'First day, YYYY-MM-DD' },
      to: { type: 'string', description: 'Last day, YYYY-MM-DD' },
      slot: { type: 'string', enum: SLOT_KEYS, description: 'Only this time slot' },
    },
  ),
  fn(
    'get_report',
    "Get one of the person's reports: highest, lowest, average, count, in-target share and averages per slot.",
    {
      type: {
        type: 'string',
        enum: ['daily', 'month-to-date', 'monthly'],
        description: 'daily = the date; month-to-date = 1st of the month to the date; monthly = the whole month before the date',
      },
      date: { type: 'string', description: 'Selected date, YYYY-MM-DD. Defaults to today.' },
    },
    ['type'],
  ),
  fn(
    'save_memory',
    'Remember a lasting, useful fact about the person, such as a routine, preference, condition or goal. Not readings.',
    { fact: { type: 'string', description: 'One short sentence, at most 200 characters' } },
    ['fact'],
  ),
  fn(
    'forget_memory',
    'Forget a note, by its id, when the person asks or the note is out of date.',
    { id: { type: 'integer', description: 'The note id' } },
    ['id'],
  ),
];

const MAX_DAYS = 92;

function daysBetween(from, to) {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

const handlers = {
  async get_readings(userId, { from, to, slot }) {
    const today = todayInZone(config.timezone);
    const end = to || today;
    const start = from || addDays(end, -13);
    if (daysBetween(start, end) > MAX_DAYS) return { error: `Please ask for ${MAX_DAYS} days or fewer at a time.` };
    const { data, pagination } = await readingService.list(userId, { from: start, to: end, slot, page: 1, limit: 60 });
    return {
      from: start,
      to: end,
      total: pagination.total,
      readings: data.map((r) => ({ date: r.date, slot: r.slotLabel, value: r.value, status: r.status, note: r.note })),
    };
  },

  async get_report(userId, { type, date }) {
    const { report } = await reportService.getReport(userId, type, date);
    const result = {
      title: report.title,
      range: report.range,
      stats: report.stats,
      inTargetPercent: report.inTargetPercent,
      statusCounts: report.statusCounts,
      slotAverages: report.slotAverages.map(({ label, count, average }) => ({ slot: label, count, average })),
    };
    if (type === 'daily') result.readings = report.readings.map((r) => ({ slot: r.slotLabel, value: r.value, status: r.status }));
    return result;
  },

  async save_memory(userId, { fact }) {
    const note = await memoryService.save(userId, fact);
    return { saved: { id: note.id, fact: note.fact } };
  },

  async forget_memory(userId, { id }) {
    await memoryService.remove(userId, id);
    return { forgotten: id };
  },
};

/**
 * Runs one tool call for this user. Never throws: bad arguments, an
 * unknown tool or a rule the app enforces all come back as { error }, so
 * the model can explain or try again.
 */
async function runTool(userId, name, rawArgs) {
  const handler = Object.hasOwn(handlers, name) ? handlers[name] : null;
  if (!handler) return { error: `Unknown tool: ${name}` };
  let args;
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    return { error: 'The tool arguments were not valid JSON.' };
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) return { error: 'The tool arguments must be an object.' };
  try {
    return await handler(userId, args);
  } catch (err) {
    if (err instanceof AppError) return { error: err.message };
    if (!config.isTest) console.error(`[ai] tool ${name} failed:`, err.message);
    return { error: 'That information is not available right now.' };
  }
}

module.exports = { TOOL_DEFINITIONS, runTool };
