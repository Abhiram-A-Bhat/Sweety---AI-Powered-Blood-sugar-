const config = require('../src/config');
const { todayInZone, addDays } = require('../src/utils/dates');
const { resetDb, createUser, api, closeAll } = require('./helpers');

beforeEach(resetDb);
afterAll(closeAll);

const DAY = '2026-10-15';
const reading = (overrides = {}) => ({ date: DAY, slot: 'morning_fasting', value: 110, ...overrides });

describe('readings', () => {
  let user;
  let client;
  beforeEach(async () => {
    user = await createUser();
    client = api(user.token);
  });

  test('adds, reads, edits and deletes a reading', async () => {
    const created = await client.post('/api/readings', reading({ note: 'before walk' }));
    expect(created.status).toBe(201);
    expect(created.body.reading).toMatchObject({
      date: DAY,
      slot: 'morning_fasting',
      slotLabel: 'Morning (fasting)',
      value: 110,
      note: 'before walk',
      status: 'in_target',
    });
    const { id } = created.body.reading;

    expect((await client.get(`/api/readings/${id}`)).body.reading.value).toBe(110);

    const edited = await client.put(`/api/readings/${id}`, { value: 145 });
    expect(edited.status).toBe(200);
    expect(edited.body.reading.value).toBe(145);
    expect(edited.body.reading.status).toBe('high');

    expect((await client.delete(`/api/readings/${id}`)).status).toBe(204);
    expect((await client.get(`/api/readings/${id}`)).status).toBe(404);
  });

  test.each([
    [{ value: '' }, 'Please enter a glucose value.'],
    [{ value: 39 }, 'Value must be between 40 and 600 mg/dl.'],
    [{ value: 601 }, 'Value must be between 40 and 600 mg/dl.'],
    [{ value: 99.5 }, 'Value must be between 40 and 600 mg/dl.'],
  ])('rejects %p with a clear message', async (patch, message) => {
    const res = await client.post('/api/readings', reading(patch));
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message, field: 'value' });
  });

  test('rejects a date in the future (in the app time zone)', async () => {
    const tomorrow = addDays(todayInZone(config.timezone), 1);
    const res = await client.post('/api/readings', reading({ date: tomorrow }));
    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('Date cannot be in the future.');

    const today = todayInZone(config.timezone);
    expect((await client.post('/api/readings', reading({ date: today }))).status).toBe(201);
  });

  test('only one reading per slot per day', async () => {
    await client.post('/api/readings', reading({ slot: 'after_lunch' })).expect(201);
    const res = await client.post('/api/readings', reading({ slot: 'after_lunch', value: 150 }));
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You already have an After lunch reading for this date.');
    // Same slot on another day is fine.
    await client.post('/api/readings', reading({ slot: 'after_lunch', date: '2026-10-14' })).expect(201);
  });

  test('maximum 4 readings per day', async () => {
    for (const slot of ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner']) {
      await client.post('/api/readings', reading({ slot })).expect(201);
    }
    const res = await client.post('/api/readings', reading({ slot: 'after_dinner' }));
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You can add only 4 readings per day.');
  });

  test('editing into a taken slot is blocked, but editing in place is fine', async () => {
    await client.post('/api/readings', reading({ slot: 'after_lunch' })).expect(201);
    const other = (await client.post('/api/readings', reading({ slot: 'after_dinner' }))).body.reading;
    const moved = await client.put(`/api/readings/${other.id}`, { slot: 'after_lunch' });
    expect(moved.status).toBe(409);
    expect(moved.body.error.message).toBe('You already have an After lunch reading for this date.');
    expect((await client.put(`/api/readings/${other.id}`, { slot: 'after_dinner', value: 160 })).status).toBe(200);
  });

  test('moving a reading onto a full day is blocked', async () => {
    for (const slot of ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner']) {
      await client.post('/api/readings', reading({ slot })).expect(201);
    }
    const other = (await client.post('/api/readings', reading({ date: '2026-10-14' }))).body.reading;
    const res = await client.put(`/api/readings/${other.id}`, { date: DAY });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You can add only 4 readings per day.');
  });

  test('parallel requests for the same slot cannot both succeed', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) => client.post('/api/readings', reading({ value: 100 + i }))),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
  });

  test("users only see and change their own readings", async () => {
    const mine = (await client.post('/api/readings', reading())).body.reading;
    const other = await createUser();
    const otherClient = api(other.token);

    expect((await otherClient.get('/api/readings')).body.data).toHaveLength(0);
    expect((await otherClient.get(`/api/readings/${mine.id}`)).status).toBe(404);
    expect((await otherClient.put(`/api/readings/${mine.id}`, { value: 300 })).status).toBe(404);
    expect((await otherClient.delete(`/api/readings/${mine.id}`)).status).toBe(404);
    // The other user can use the same slot on the same day.
    expect((await otherClient.post('/api/readings', reading())).status).toBe(201);
    expect((await client.get(`/api/readings/${mine.id}`)).body.reading.value).toBe(110);
  });

  test('paginates GET /readings and sorts newest first', async () => {
    const days = ['2026-10-10', '2026-10-11', '2026-10-12'];
    for (const date of days) {
      for (const slot of ['after_dinner', 'morning_fasting']) {
        await client.post('/api/readings', reading({ date, slot })).expect(201);
      }
    }
    const page1 = await client.get('/api/readings?page=1&limit=4');
    expect(page1.body.pagination).toEqual({ page: 1, limit: 4, total: 6, totalPages: 2, hasNext: true, hasPrev: false });
    expect(page1.body.data.map((r) => `${r.date}/${r.slot}`)).toEqual([
      '2026-10-12/morning_fasting',
      '2026-10-12/after_dinner',
      '2026-10-11/morning_fasting',
      '2026-10-11/after_dinner',
    ]);
    const page2 = await client.get('/api/readings?page=2&limit=4');
    expect(page2.body.data).toHaveLength(2);
    expect(page2.body.pagination.hasNext).toBe(false);

    const filtered = await client.get('/api/readings?from=2026-10-11&to=2026-10-11&slot=after_dinner');
    expect(filtered.body.data).toHaveLength(1);

    expect((await client.get('/api/readings?page=0')).status).toBe(422);
    expect((await client.get('/api/readings?limit=1000')).body.pagination.limit).toBe(100);
  });

  test('editing can clear the note', async () => {
    const { id } = (await client.post('/api/readings', reading({ note: 'before walk' }))).body.reading;
    const res = await client.put(`/api/readings/${id}`, { note: null });
    expect(res.body.reading.note).toBeNull();
  });

  test('ids and page numbers too large for the database are not server errors', async () => {
    expect((await client.get('/api/readings/99999999999')).status).toBe(400);
    expect((await client.get('/api/readings?page=1e20')).status).toBe(200);
  });

  test('exports readings as CSV', async () => {
    await client.post('/api/readings', reading({ note: 'felt, "dizzy"' })).expect(201);
    const res = await client.get('/api/readings/export.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.text).toContain('Date,Slot,Value (mg/dl),Status,Note');
    expect(res.text).toContain('2026-10-15,Morning (fasting),110,in_target,"felt, ""dizzy"""');
  });
});
