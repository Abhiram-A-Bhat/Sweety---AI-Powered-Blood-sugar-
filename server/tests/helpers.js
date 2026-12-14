const request = require('supertest');
const { createApp } = require('../src/app');
const { migrate } = require('../src/db/migrate');
const { pool } = require('../src/db/pool');
const cache = require('../src/services/cache');
const ai = require('../src/ai/client');

const app = createApp();

async function resetDb() {
  await migrate({ log: () => {} });
  await pool.query('TRUNCATE users, readings, doctor_patients, reminder_logs, chat_messages, ai_memories RESTART IDENTITY CASCADE');
  cache._setStore(cache.createMemoryStore());
  ai._setClient(null);
}

let counter = 0;
async function createUser(overrides = {}) {
  counter += 1;
  const body = {
    name: `User ${counter}`,
    email: `user${counter}@example.com`,
    password: 'secret123',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body).expect(201);
  return { ...res.body.user, token: res.body.token, password: body.password };
}

function api(token) {
  const auth = (r) => (token ? r.set('Authorization', `Bearer ${token}`) : r);
  return {
    get: (url) => auth(request(app).get(url)),
    post: (url, body) => auth(request(app).post(url)).send(body),
    put: (url, body) => auth(request(app).put(url)).send(body),
    delete: (url) => auth(request(app).delete(url)),
  };
}

async function closeAll() {
  await cache.close().catch(() => {});
  await pool.end();
}

module.exports = { app, resetDb, createUser, api, closeAll };
