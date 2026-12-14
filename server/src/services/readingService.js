const { query, withTransaction } = require('../db/pool');
const cache = require('./cache');
const { MESSAGES, validateReadingInput } = require('../utils/readingValidation');
const { SLOTS, MAX_READINGS_PER_DAY, slotLabel, classify } = require('../utils/slots');
const { isValidDateString } = require('../utils/dates');
const { validationError, conflict, notFound } = require('../utils/errors');

// Sort readings by date, newest first, then by slot order within a day.
const SLOT_ORDER_SQL = `CASE slot ${SLOTS.map((s) => `WHEN '${s.key}' THEN ${s.order}`).join(' ')} END`;

function toReading(row) {
  return {
    id: row.id,
    date: row.reading_date,
    slot: row.slot,
    slotLabel: slotLabel(row.slot),
    value: row.value,
    note: row.note,
    status: classify(row.value, row.slot),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function throwFirstError(errors) {
  const fields = Object.keys(errors);
  if (fields.length) throw validationError(errors[fields[0]], fields[0], errors);
}

/**
 * Checks the two day-level rules inside the open transaction:
 *  - at most 4 readings per day
 *  - at most one reading per slot per day
 * When the day is already full we report the 4-per-day rule, because that is
 * the reason no slot is free. `excludeId` skips the reading being edited.
 */
async function assertDayRules(client, userId, date, slot, excludeId = null) {
  // Serialise writes for the same user and day so two parallel requests
  // cannot both pass the checks.
  await client.query('SELECT pg_advisory_xact_lock($1, hashtext($2))', [userId, date]);
  const { rows } = await client.query(
    `SELECT id, slot FROM readings WHERE user_id = $1 AND reading_date = $2 AND ($3::int IS NULL OR id <> $3)`,
    [userId, date, excludeId],
  );
  if (rows.length >= MAX_READINGS_PER_DAY) {
    throw conflict(MESSAGES.maxPerDay, { field: 'date' });
  }
  if (rows.some((r) => r.slot === slot)) {
    throw conflict(MESSAGES.slotTaken(slotLabel(slot)), { field: 'slot' });
  }
}

function mapUniqueViolation(err, slot) {
  if (err.code === '23505') return conflict(MESSAGES.slotTaken(slotLabel(slot)), { field: 'slot' });
  return err;
}

async function create(userId, body) {
  const { errors, value } = validateReadingInput(body);
  throwFirstError(errors);

  const reading = await withTransaction(async (client) => {
    await assertDayRules(client, userId, value.date, value.slot);
    try {
      const { rows } = await client.query(
        `INSERT INTO readings (user_id, reading_date, slot, value, note)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [userId, value.date, value.slot, value.value, value.note ?? null],
      );
      return toReading(rows[0]);
    } catch (err) {
      throw mapUniqueViolation(err, value.slot);
    }
  });
  await cache.invalidateUser(userId);
  return reading;
}

async function getById(userId, id) {
  const { rows } = await query('SELECT * FROM readings WHERE id = $1 AND user_id = $2', [id, userId]);
  if (!rows[0]) throw notFound('Reading not found.');
  return toReading(rows[0]);
}

async function update(userId, id, body) {
  const { errors, value } = validateReadingInput(body, { partial: true });
  throwFirstError(errors);

  const reading = await withTransaction(async (client) => {
    // Users can only ever touch their own readings: the user_id filter makes
    // someone else's reading look like it does not exist.
    const { rows } = await client.query(
      'SELECT * FROM readings WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [id, userId],
    );
    const current = rows[0];
    if (!current) throw notFound('Reading not found.');

    const next = {
      date: value.date ?? current.reading_date,
      slot: value.slot ?? current.slot,
      value: value.value ?? current.value,
      note: value.note !== undefined ? value.note : current.note,
    };
    if (next.date !== current.reading_date || next.slot !== current.slot) {
      await assertDayRules(client, userId, next.date, next.slot, current.id);
    }
    try {
      const result = await client.query(
        `UPDATE readings SET reading_date = $1, slot = $2, value = $3, note = $4, updated_at = NOW()
         WHERE id = $5 RETURNING *`,
        [next.date, next.slot, next.value, next.note, current.id],
      );
      return toReading(result.rows[0]);
    } catch (err) {
      throw mapUniqueViolation(err, next.slot);
    }
  });
  await cache.invalidateUser(userId);
  return reading;
}

async function remove(userId, id) {
  const { rowCount } = await query('DELETE FROM readings WHERE id = $1 AND user_id = $2', [id, userId]);
  if (!rowCount) throw notFound('Reading not found.');
  await cache.invalidateUser(userId);
}

/** Builds the WHERE clause shared by listing and CSV export. */
function buildFilters(userId, { from, to, slot } = {}) {
  const where = ['user_id = $1'];
  const params = [userId];
  if (from !== undefined && from !== '') {
    if (!isValidDateString(from)) throw validationError('"from" must be a date (YYYY-MM-DD).', 'from');
    params.push(from);
    where.push(`reading_date >= $${params.length}`);
  }
  if (to !== undefined && to !== '') {
    if (!isValidDateString(to)) throw validationError('"to" must be a date (YYYY-MM-DD).', 'to');
    params.push(to);
    where.push(`reading_date <= $${params.length}`);
  }
  if (slot !== undefined && slot !== '') {
    if (!SLOTS.some((s) => s.key === slot)) throw validationError(MESSAGES.slotInvalid, 'slot');
    params.push(slot);
    where.push(`slot = $${params.length}`);
  }
  return { where: where.join(' AND '), params };
}

function parsePositiveInt(raw, fallback, field, max) {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw validationError(`"${field}" must be a positive whole number.`, field);
  return max ? Math.min(n, max) : n;
}

/** Paginated list: GET /readings?page=1&limit=20 (limit capped at 100). */
async function list(userId, queryParams = {}) {
  const page = parsePositiveInt(queryParams.page, 1, 'page', 1_000_000);
  const limit = parsePositiveInt(queryParams.limit, 20, 'limit', 100);
  const { where, params } = buildFilters(userId, queryParams);

  const countResult = await query(`SELECT COUNT(*) AS total FROM readings WHERE ${where}`, params);
  const total = countResult.rows[0].total;
  const { rows } = await query(
    `SELECT * FROM readings WHERE ${where}
     ORDER BY reading_date DESC, ${SLOT_ORDER_SQL} ASC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    data: rows.map(toReading),
    pagination: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  // Quote and neutralise values that spreadsheet apps would treat as formulas.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

async function exportCsv(userId, queryParams = {}) {
  const { where, params } = buildFilters(userId, queryParams);
  const { rows } = await query(
    `SELECT * FROM readings WHERE ${where} ORDER BY reading_date ASC, ${SLOT_ORDER_SQL} ASC`,
    params,
  );
  const header = ['Date', 'Slot', 'Value (mg/dl)', 'Status', 'Note'];
  const lines = rows.map(toReading).map((r) =>
    [r.date, r.slotLabel, r.value, r.status, r.note].map(csvCell).join(','),
  );
  return [header.join(','), ...lines].join('\n') + '\n';
}

module.exports = { create, getById, update, remove, list, exportCsv, toReading, SLOT_ORDER_SQL };
