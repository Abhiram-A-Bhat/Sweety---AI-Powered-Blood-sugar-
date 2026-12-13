const { Queue, Worker } = require('bullmq');
const config = require('../config');
const { generateReminderLogs } = require('../services/reminderService');
const { todayInZone } = require('../utils/dates');

const QUEUE_NAME = 'sweety-reminders';

function connectionFromUrl(url) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port) || 6379,
    username: u.username || undefined,
    password: u.password || undefined,
    db: u.pathname && u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
    maxRetriesPerRequest: null, // required by BullMQ workers
  };
}

/**
 * Starts the BullMQ queue and worker and registers a repeatable job that
 * runs every day at REMINDER_CRON (in APP_TIMEZONE). The worker logs a
 * reminder for each patient with fewer than 4 readings that day.
 */
async function startReminderJobs({ log = console.log } = {}) {
  const connection = connectionFromUrl(config.redisUrl);
  const queue = new Queue(QUEUE_NAME, { connection });
  await queue.upsertJobScheduler(
    'daily-reminder',
    { pattern: config.reminderCron, tz: config.timezone },
    { name: 'daily-reminder', data: {}, opts: { removeOnComplete: 50, removeOnFail: 50 } },
  );

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const date = job.data.date || todayInZone(config.timezone);
      const logs = await generateReminderLogs(date);
      log(`[reminders] ${date}: ${logs.length} patient(s) with fewer than 4 readings`);
      logs.forEach((l) => log(`[reminders]   ${l.message}`));
      return { date, reminders: logs.length };
    },
    { connection },
  );
  worker.on('failed', (job, err) => console.error('[reminders] job failed:', err.message));
  log(`[reminders] daily job scheduled with cron "${config.reminderCron}" (${config.timezone})`);

  return {
    queue,
    worker,
    // Lets an admin trigger the job right away (used by the demo script).
    runNow: (date) => queue.add('manual-reminder', { date }, { removeOnComplete: 50 }),
    async close() {
      await worker.close();
      await queue.close();
    },
  };
}

module.exports = { startReminderJobs, QUEUE_NAME };
