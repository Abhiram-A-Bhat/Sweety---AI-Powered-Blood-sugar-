const { query } = require('../db/pool');
const { SLOTS, MAX_READINGS_PER_DAY, slotLabel } = require('../utils/slots');

/**
 * Writes one reminder log row for every patient who has fewer than 4
 * readings on `date`. Running it twice for the same date does not create
 * duplicates (unique per user and day; the count is refreshed instead).
 * Used by the BullMQ worker and by `npm run reminders:run`.
 */
async function generateReminderLogs(date) {
  const { rows } = await query(
    `SELECT u.id, u.name, COALESCE(ARRAY_AGG(r.slot) FILTER (WHERE r.slot IS NOT NULL), '{}') AS slots
     FROM users u
     LEFT JOIN readings r ON r.user_id = u.id AND r.reading_date = $1
     WHERE u.role = 'patient'
     GROUP BY u.id, u.name
     HAVING COUNT(r.id) < $2`,
    [date, MAX_READINGS_PER_DAY],
  );

  const logs = [];
  for (const user of rows) {
    const missing = SLOTS.map((s) => s.key).filter((key) => !user.slots.includes(key));
    const count = MAX_READINGS_PER_DAY - missing.length;
    const message = `Hi ${user.name}, you logged ${count} of 4 readings on ${date}. Missing: ${missing
      .map(slotLabel)
      .join(', ')}.`;
    const result = await query(
      `INSERT INTO reminder_logs (user_id, reminder_date, readings_count, missing_slots, message)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, reminder_date)
       DO UPDATE SET readings_count = EXCLUDED.readings_count, missing_slots = EXCLUDED.missing_slots,
                     message = EXCLUDED.message, created_at = NOW()
       RETURNING id, user_id AS "userId", reminder_date AS "date", readings_count AS "readingsCount",
                 missing_slots AS "missingSlots", message`,
      [user.id, date, count, missing, message],
    );
    logs.push(result.rows[0]);
  }
  return logs;
}

async function listForUser(userId, limit = 30) {
  const { rows } = await query(
    `SELECT id, reminder_date AS "date", readings_count AS "readingsCount",
            missing_slots AS "missingSlots", message, created_at AS "createdAt"
     FROM reminder_logs WHERE user_id = $1 ORDER BY reminder_date DESC LIMIT $2`,
    [userId, limit],
  );
  return rows;
}

module.exports = { generateReminderLogs, listForUser };
