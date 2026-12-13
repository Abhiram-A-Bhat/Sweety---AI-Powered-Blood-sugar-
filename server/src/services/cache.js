const config = require('../config');

/**
 * Report cache. Uses Redis when REDIS_URL is set, otherwise a small in-memory
 * store, so the app runs with no extra services. Every cached key is tracked
 * per user, so all of a user's reports can be cleared when a reading changes.
 */

function createMemoryStore() {
  const entries = new Map(); // key -> { value, expiresAt }
  const userKeys = new Map(); // userId -> Set(keys)
  return {
    kind: 'memory',
    async get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      if (entry.expiresAt < Date.now()) {
        entries.delete(key);
        return null;
      }
      return entry.value;
    },
    async set(userId, key, value, ttlSeconds) {
      entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
      if (!userKeys.has(userId)) userKeys.set(userId, new Set());
      userKeys.get(userId).add(key);
    },
    async invalidateUser(userId) {
      const keys = userKeys.get(userId);
      if (keys) keys.forEach((k) => entries.delete(k));
      userKeys.delete(userId);
    },
    async ping() {
      return true;
    },
    async close() {
      entries.clear();
      userKeys.clear();
    },
  };
}

function createRedisStore(url) {
  const Redis = require('ioredis');
  const redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
  redis.on('error', (err) => {
    if (!config.isTest) console.error('[cache] Redis error:', err.message);
  });
  const setKey = (userId) => `sweety:report-keys:${userId}`;
  return {
    kind: 'redis',
    redis,
    async get(key) {
      const raw = await redis.get(key);
      return raw ? JSON.parse(raw) : null;
    },
    async set(userId, key, value, ttlSeconds) {
      await redis
        .multi()
        .set(key, JSON.stringify(value), 'EX', ttlSeconds)
        .sadd(setKey(userId), key)
        .expire(setKey(userId), ttlSeconds)
        .exec();
    },
    async invalidateUser(userId) {
      const keys = await redis.smembers(setKey(userId));
      if (keys.length) await redis.del(...keys);
      await redis.del(setKey(userId));
    },
    async ping() {
      return (await redis.ping()) === 'PONG';
    },
    async close() {
      await redis.quit();
    },
  };
}

let store = config.redisUrl ? createRedisStore(config.redisUrl) : createMemoryStore();

function reportKey(userId, type, date) {
  return `sweety:report:${userId}:${type}:${date}`;
}

/**
 * Returns the cached value or computes, stores and returns it.
 * A cache failure never breaks the request: we fall back to computing.
 */
async function getOrSet(userId, key, compute) {
  try {
    const hit = await store.get(key);
    if (hit) return { value: hit, cached: true };
  } catch {
    /* cache unavailable – compute instead */
  }
  const value = await compute();
  try {
    await store.set(userId, key, value, config.reportCacheTtl);
  } catch {
    /* ignore */
  }
  return { value, cached: false };
}

async function invalidateUser(userId) {
  try {
    await store.invalidateUser(userId);
  } catch {
    /* ignore – entries expire on their own */
  }
}

module.exports = {
  reportKey,
  getOrSet,
  invalidateUser,
  kind: () => store.kind,
  ping: () => store.ping(),
  close: () => store.close(),
  // For tests: swap the store.
  _setStore(newStore) {
    store = newStore;
  },
  createMemoryStore,
  createRedisStore,
};
