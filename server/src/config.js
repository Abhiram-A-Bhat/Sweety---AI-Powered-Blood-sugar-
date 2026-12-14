const path = require('path');

// One .env file lives in the project root and is shared by server and client.
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const env = process.env.NODE_ENV || 'development';
const isTest = env === 'test';

function required(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

const config = {
  env,
  isTest,
  port: Number(process.env.PORT) || 4000,
  databaseUrl: isTest
    ? required('TEST_DATABASE_URL', 'postgres://postgres:postgres@localhost:5432/sweety_test')
    : required('DATABASE_URL', 'postgres://postgres:postgres@localhost:5432/sweety'),
  jwtSecret: required('JWT_SECRET', isTest ? 'test-secret' : undefined),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  // Tests use the in-memory cache; the Redis test creates its own client.
  redisUrl: isTest ? '' : process.env.REDIS_URL || '',
  reportCacheTtl: Number(process.env.REPORT_CACHE_TTL_SECONDS) || 300,
  enableJobs: process.env.ENABLE_JOBS === 'true',
  reminderCron: process.env.REMINDER_CRON || '0 21 * * *',
  bcryptRounds: isTest ? 4 : 10,
  // Optional AI features (Groq). Tests never use a real key; they install a fake client.
  groqApiKey: isTest ? '' : process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
};

module.exports = config;
