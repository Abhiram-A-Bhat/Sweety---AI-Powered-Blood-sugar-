const { generateReminderLogs } = require('../src/services/reminderService');
const { resetDb, createUser, api, closeAll } = require('./helpers');

beforeEach(resetDb);
afterAll(closeAll);

describe('daily reminder job', () => {
  test('logs a reminder for patients with fewer than 4 readings', async () => {
    const complete = await createUser({ name: 'Complete' });
    const partial = await createUser({ name: 'Partial' });
    await createUser({ name: 'Doc', role: 'doctor' });

    for (const slot of ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner']) {
      await api(complete.token).post('/api/readings', { date: '2026-10-15', slot, value: 120 }).expect(201);
    }
    await api(partial.token).post('/api/readings', { date: '2026-10-15', slot: 'after_lunch', value: 120 }).expect(201);

    const logs = await generateReminderLogs('2026-10-15');
    expect(logs).toHaveLength(1); // doctors and complete days get no reminder
    expect(logs[0]).toMatchObject({ userId: partial.id, readingsCount: 1 });
    expect(logs[0].missingSlots).toEqual(['morning_fasting', 'after_breakfast', 'after_dinner']);
    expect(logs[0].message).toContain('Missing: Morning (fasting), After breakfast, After dinner');

    // Running again does not create duplicates.
    await generateReminderLogs('2026-10-15');
    const mine = await api(partial.token).get('/api/care-team/reminders');
    expect(mine.body.reminders).toHaveLength(1);
  });
});
