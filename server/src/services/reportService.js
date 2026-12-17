const config = require('../config');
const { query } = require('../db/pool');
const cache = require('./cache');
const { toReading, SLOT_ORDER_SQL } = require('./readingService');
const { SLOTS } = require('../utils/slots');
const {
  isValidDateString,
  todayInZone,
  firstOfMonth,
  previousMonthRange,
  eachDay,
} = require('../utils/dates');
const { validationError, badRequest } = require('../utils/errors');
const { MESSAGES } = require('../utils/readingValidation');

const REPORT_TYPES = {
  daily: {
    title: 'Daily report',
    range: (date) => ({ start: date, end: date }),
  },
  'month-to-date': {
    title: 'Month-to-date report',
    range: (date) => ({ start: firstOfMonth(date), end: date }),
  },
  monthly: {
    title: 'Monthly report',
    // The whole previous month, e.g. 15 Oct 2026 -> 1 Sep – 30 Sep 2026.
    range: (date) => previousMonthRange(date),
  },
};

// Estimated HbA1c needs enough readings to mean anything.
const MIN_READINGS_FOR_A1C = 10;

const round1 = (n) => (n === null || n === undefined ? null : Math.round(Number(n) * 10) / 10);

function resolveDate(date) {
  const today = todayInZone(config.timezone);
  if (date === undefined || date === '') return today;
  if (!isValidDateString(date)) throw validationError(MESSAGES.dateInvalid, 'date');
  if (date > today) throw validationError(MESSAGES.futureDate, 'date');
  return date;
}

async function computeReport(userId, type, date) {
  const { title, range } = REPORT_TYPES[type];
  const { start, end } = range(date);

  const { rows } = await query(
    `SELECT * FROM readings WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
     ORDER BY reading_date ASC, ${SLOT_ORDER_SQL} ASC`,
    [userId, start, end],
  );
  const readings = rows.map(toReading);
  const values = readings.map((r) => r.value);
  const count = values.length;

  const stats = {
    count,
    highest: count ? Math.max(...values) : null,
    lowest: count ? Math.min(...values) : null,
    // Rounded to 1 decimal place, as the brief asks.
    average: count ? round1(values.reduce((a, b) => a + b, 0) / count) : null,
  };

  // Estimated HbA1c from the average (ADAG formula, Nathan et al. 2008):
  // HbA1c % = (average mg/dl + 46.7) / 28.7. Only for month-long reports.
  const estimatedA1c =
    type !== 'daily' && count >= MIN_READINGS_FOR_A1C
      ? { percent: round1((values.reduce((a, b) => a + b, 0) / count + 46.7) / 28.7), readings: count }
      : null;

  // Extras for the UI: how readings sit against common targets,
  // averages per slot and one point per day for the chart.
  const statusCounts = { low: 0, below_target: 0, in_target: 0, high: 0 };
  readings.forEach((r) => {
    statusCounts[r.status] += 1;
  });
  const inTargetPercent = count ? round1((statusCounts.in_target / count) * 100) : null;

  const slotAverages = SLOTS.map((slot) => {
    const slotValues = readings.filter((r) => r.slot === slot.key).map((r) => r.value);
    return {
      slot: slot.key,
      label: slot.label,
      count: slotValues.length,
      average: slotValues.length ? round1(slotValues.reduce((a, b) => a + b, 0) / slotValues.length) : null,
    };
  });

  const byDate = new Map();
  readings.forEach((r) => {
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);
  });
  const series = eachDay(start, end).map((day) => {
    const dayReadings = byDate.get(day) || [];
    const point = { date: day, count: dayReadings.length, average: null };
    if (dayReadings.length) {
      point.average = round1(dayReadings.reduce((a, r) => a + r.value, 0) / dayReadings.length);
      point.highest = Math.max(...dayReadings.map((r) => r.value));
      point.lowest = Math.min(...dayReadings.map((r) => r.value));
    }
    SLOTS.forEach((slot) => {
      const reading = dayReadings.find((r) => r.slot === slot.key);
      point[slot.key] = reading ? reading.value : null;
    });
    return point;
  });

  return {
    type,
    title,
    selectedDate: date,
    range: { start, end },
    isEmpty: count === 0,
    emptyMessage: count === 0 ? 'No readings yet for this period. Add a reading to see your report.' : null,
    stats,
    estimatedA1c,
    statusCounts,
    inTargetPercent,
    slotAverages,
    series,
    daysWithReadings: byDate.size,
    // The daily report lists each reading with its slot. Longer reports
    // include them too, so the UI can show a table under the chart.
    readings,
  };
}

/** Returns { report, cached } for one report type. */
async function getReport(userId, type, rawDate) {
  if (!REPORT_TYPES[type]) {
    throw badRequest(`Unknown report type. Use one of: ${Object.keys(REPORT_TYPES).join(', ')}.`);
  }
  const date = resolveDate(rawDate);
  const { value, cached } = await cache.getOrSet(userId, cache.reportKey(userId, type, date), () =>
    computeReport(userId, type, date),
  );
  return { report: value, cached };
}

/** All three reports for one selected date. */
async function getSummary(userId, rawDate) {
  const date = resolveDate(rawDate);
  const entries = await Promise.all(
    Object.keys(REPORT_TYPES).map(async (type) => [type, (await getReport(userId, type, date)).report]),
  );
  return { selectedDate: date, reports: Object.fromEntries(entries) };
}

module.exports = { getReport, getSummary, computeReport, REPORT_TYPES };
