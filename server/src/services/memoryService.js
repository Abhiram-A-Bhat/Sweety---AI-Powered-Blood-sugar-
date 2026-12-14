const { query } = require('../db/pool');
const { validationError, notFound } = require('../utils/errors');

/**
 * Notes the assistant keeps about one user ("walks after dinner"). This is
 * how Ask Sweety gets to know a person over time. Users can see every note
 * and delete any of them.
 */

const MAX_NOTES = 30;
const MAX_LENGTH = 200;

const toMemory = (row) => ({ id: row.id, fact: row.fact, createdAt: row.created_at });

/** Newest first. */
async function list(userId) {
  const { rows } = await query('SELECT * FROM ai_memories WHERE user_id = $1 ORDER BY id DESC', [userId]);
  return rows.map(toMemory);
}

async function findSame(userId, fact) {
  const { rows } = await query('SELECT * FROM ai_memories WHERE user_id = $1 AND LOWER(fact) = LOWER($2)', [
    userId,
    fact,
  ]);
  return rows[0] ? toMemory(rows[0]) : null;
}

/**
 * Saves a note. Saving the same note again (in any letter case) returns the
 * one already kept. Past 30 notes, the oldest is dropped.
 */
async function save(userId, rawFact) {
  const fact = typeof rawFact === 'string' ? rawFact.trim() : '';
  if (!fact) throw validationError('A note cannot be empty.', 'fact');
  if (fact.length > MAX_LENGTH) throw validationError(`A note can be at most ${MAX_LENGTH} characters.`, 'fact');

  const existing = await findSame(userId, fact);
  if (existing) return existing;
  let saved;
  try {
    const { rows } = await query('INSERT INTO ai_memories (user_id, fact) VALUES ($1, $2) RETURNING *', [userId, fact]);
    saved = toMemory(rows[0]);
  } catch (err) {
    // Saved by a parallel request a moment ago.
    if (err.code === '23505') return findSame(userId, fact);
    throw err;
  }
  await query(
    `DELETE FROM ai_memories WHERE user_id = $1 AND id NOT IN (
       SELECT id FROM ai_memories WHERE user_id = $1 ORDER BY id DESC LIMIT $2)`,
    [userId, MAX_NOTES],
  );
  return saved;
}

async function remove(userId, id) {
  const noteId = Number(id);
  const { rowCount } = Number.isInteger(noteId) && noteId > 0 && noteId <= 2147483647
    ? await query('DELETE FROM ai_memories WHERE id = $1 AND user_id = $2', [noteId, userId])
    : { rowCount: 0 };
  if (!rowCount) throw notFound('Note not found.');
}

module.exports = { list, save, remove, MAX_NOTES };
