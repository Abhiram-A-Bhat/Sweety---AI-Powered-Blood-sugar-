// Runs the reminder job once without Redis/BullMQ.
// Usage: npm run reminders:run -- 2026-10-15   (defaults to today)
const config = require('../src/config');
const { pool } = require('../src/db/pool');
const { generateReminderLogs } = require('../src/services/reminderService');
const { todayInZone, isValidDateString } = require('../src/utils/dates');

const date = process.argv[2] || todayInZone(config.timezone);
if (!isValidDateString(date)) {
  console.error('Please pass a date as YYYY-MM-DD');
  process.exit(1);
}

generateReminderLogs(date)
  .then((logs) => {
    console.log(`${date}: ${logs.length} reminder(s) logged`);
    logs.forEach((l) => console.log(`  - ${l.message}`));
  })
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
