const config = require('./config');
const { createApp } = require('./app');
const { migrate } = require('./db/migrate');
const { pool } = require('./db/pool');
const cache = require('./services/cache');

async function main() {
  await migrate();
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`Sweety API listening on http://localhost:${config.port} (docs at /api/docs)`);
    console.log(`Report cache: ${cache.kind()}`);
  });

  let jobs = null;
  if (config.enableJobs && config.redisUrl) {
    const { startReminderJobs } = require('./jobs/reminderQueue');
    jobs = await startReminderJobs();
  } else if (config.enableJobs) {
    console.warn('ENABLE_JOBS=true but REDIS_URL is empty – reminder job not started.');
  }

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down…`);
    server.close();
    if (jobs) await jobs.close();
    await cache.close().catch(() => {});
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
