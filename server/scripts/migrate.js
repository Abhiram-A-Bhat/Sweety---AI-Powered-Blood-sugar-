const { migrate } = require('../src/db/migrate');
const { pool } = require('../src/db/pool');

migrate()
  .then(() => console.log('Database is up to date.'))
  .catch((err) => {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
