const { Pool, types } = require('pg');
const config = require('../config');

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Date objects.
// A reading's date has no time zone, so converting it to a Date would only
// introduce off-by-one-day bugs.
types.setTypeParser(1082, (value) => value);
// COUNT(*) is BIGINT (int8); our counts are small, so read them as numbers.
types.setTypeParser(20, (value) => parseInt(value, 10));

const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });

function query(text, params) {
  return pool.query(text, params);
}

async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
