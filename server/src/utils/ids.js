// Ids are PostgreSQL SERIAL (32-bit). Anything else can't match a row, and
// would make the query itself fail, so it is rejected up front.
const MAX_ID = 2147483647;
const { badRequest } = require('./errors');

function parseId(raw, what) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw badRequest(`Invalid ${what} id.`);
  return id;
}

module.exports = { parseId };
