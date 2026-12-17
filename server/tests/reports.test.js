const cache = require('../src/services/cache');
const { resetDb, createUser, api, closeAll } = require('./helpers');

beforeEach(resetDb);
afterAll(closeAll);

async function seed(client, rows) {
  for (const [date, slot, value] of rows) {
    await client.post('/api/readings', { date, slot, value }).expect(201);
  }
}

describe('reports', () => {
  let client;
  beforeEach(async () => {
    const user = await createUser();
    client = api(user.token);
    await seed(client, [
      ['2026-09-01', 'morning_fasting', 100], // previous month
      ['2026-09-30', 'after_dinner', 201],
      ['2026-10-01', 'morning_fasting', 95], // month to date
      ['2026-10-14', 'after_lunch', 180],
      ['2026-10-15', 'morning_fasting', 101], // selected day
      ['2026-10-15', 'after_breakfast', 140],
      ['2026-10-15', 'after_dinner', 162],
      ['2026-10-16', 'after_lunch', 300], // after the selected date: must be ignored
    ]);
  });

  test('daily report: selected date only, with each reading and its slot', async () => {
    const res = await client.get('/api/reports/daily?date=2026-10-15');
    expect(res.status).toBe(200);
    const { report } = res.body;
    expect(report.range).toEqual({ start: '2026-10-15', end: '2026-10-15' });
    expect(report.stats).toEqual({ count: 3, highest: 162, lowest: 101, average: 134.3 });
    expect(report.readings.map((r) => [r.slotLabel, r.value])).toEqual([
      ['Morning (fasting)', 101],
      ['After breakfast', 140],
      ['After dinner', 162],
    ]);
  });

  test('month-to-date report: 1st of the month to the selected date', async () => {
    const { report } = (await client.get('/api/reports/month-to-date?date=2026-10-15')).body;
    expect(report.range).toEqual({ start: '2026-10-01', end: '2026-10-15' });
    // 95, 180, 101, 140, 162 -> avg 135.6
    expect(report.stats).toEqual({ count: 5, highest: 180, lowest: 95, average: 135.6 });
    expect(report.series).toHaveLength(15);
    expect(report.daysWithReadings).toBe(3);
  });

  test('monthly report: the whole previous month', async () => {
    const { report } = (await client.get('/api/reports/monthly?date=2026-10-15')).body;
    expect(report.range).toEqual({ start: '2026-09-01', end: '2026-09-30' });
    expect(report.stats).toEqual({ count: 2, highest: 201, lowest: 100, average: 150.5 });
  });

  test('average is rounded to 1 decimal place', async () => {
    const other = api((await createUser()).token);
    await seed(other, [
      ['2026-10-15', 'morning_fasting', 100],
      ['2026-10-15', 'after_breakfast', 100],
      ['2026-10-15', 'after_lunch', 101],
    ]);
    const { report } = (await other.get('/api/reports/daily?date=2026-10-15')).body;
    expect(report.stats.average).toBe(100.3); // 100.333…
  });

  test('estimates HbA1c from the average once there are 10 readings', async () => {
    const other = api((await createUser()).token);
    const slots = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
    const rows = [];
    for (const day of ['01', '02', '03']) for (const slot of slots) rows.push([`2026-09-${day}`, slot, 154]);
    await seed(other, rows);
    const monthly = (await other.get('/api/reports/monthly?date=2026-10-15')).body.report;
    // (154 + 46.7) / 28.7 = 6.99
    expect(monthly.estimatedA1c).toEqual({ percent: 7.0, readings: 12 });
    // Too few readings, or a single day: no estimate.
    expect((await client.get('/api/reports/monthly?date=2026-10-15')).body.report.estimatedA1c).toBeNull();
    expect((await other.get('/api/reports/daily?date=2026-09-01')).body.report.estimatedA1c).toBeNull();
  });

  test('empty period returns a friendly empty state', async () => {
    const { report } = (await client.get('/api/reports/daily?date=2026-08-01')).body;
    expect(report.isEmpty).toBe(true);
    expect(report.stats).toEqual({ count: 0, highest: null, lowest: null, average: null });
    expect(report.emptyMessage).toMatch(/No readings yet/);
  });

  test('summary returns all three reports', async () => {
    const res = await client.get('/api/reports/summary?date=2026-10-15');
    expect(Object.keys(res.body.reports)).toEqual(['daily', 'month-to-date', 'monthly']);
  });

  test('rejects unknown types and bad or future dates', async () => {
    expect((await client.get('/api/reports/weekly?date=2026-10-15')).status).toBe(400);
    expect((await client.get('/api/reports/daily?date=15-10-2026')).status).toBe(422);
    const future = await client.get('/api/reports/daily?date=2999-01-01');
    expect(future.status).toBe(422);
    expect(future.body.error.message).toBe('Date cannot be in the future.');
  });

  test('cached report is cleared when a reading changes', async () => {
    const first = await client.get('/api/reports/daily?date=2026-10-15');
    expect(first.headers['x-cache']).toBe('MISS');
    const second = await client.get('/api/reports/daily?date=2026-10-15');
    expect(second.headers['x-cache']).toBe('HIT');

    await client.post('/api/readings', { date: '2026-10-15', slot: 'after_lunch', value: 120 }).expect(201);
    const third = await client.get('/api/reports/daily?date=2026-10-15');
    expect(third.headers['x-cache']).toBe('MISS');
    expect(third.body.report.stats.count).toBe(4);
  });

  test("one user's cache is never served to another user", async () => {
    await client.get('/api/reports/daily?date=2026-10-15');
    const other = api((await createUser()).token);
    const res = await other.get('/api/reports/daily?date=2026-10-15');
    expect(res.headers['x-cache']).toBe('MISS');
    expect(res.body.report.isEmpty).toBe(true);
  });
});

// Runs only when a Redis server is available (e.g. TEST_REDIS_URL=redis://localhost:6379/15).
const redisUrl = process.env.TEST_REDIS_URL;
(redisUrl ? describe : describe.skip)('Redis report cache', () => {
  let store;
  beforeAll(() => {
    store = cache.createRedisStore(redisUrl);
  });
  afterAll(() => store.close());

  test('stores reports and clears all of a user\'s keys', async () => {
    await store.redis.flushdb();
    await store.set(1, 'sweety:report:1:daily:2026-10-15', { a: 1 }, 60);
    await store.set(1, 'sweety:report:1:monthly:2026-10-15', { b: 2 }, 60);
    await store.set(2, 'sweety:report:2:daily:2026-10-15', { c: 3 }, 60);
    expect(await store.get('sweety:report:1:daily:2026-10-15')).toEqual({ a: 1 });
    await store.invalidateUser(1);
    expect(await store.get('sweety:report:1:daily:2026-10-15')).toBeNull();
    expect(await store.get('sweety:report:1:monthly:2026-10-15')).toBeNull();
    expect(await store.get('sweety:report:2:daily:2026-10-15')).toEqual({ c: 3 });
  });
});
