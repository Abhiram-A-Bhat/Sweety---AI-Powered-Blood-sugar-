const ai = require('../src/ai/client');
const { resetDb, createUser, api, closeAll } = require('./helpers');
const { fakeGroq } = require('./fakeGroq');

beforeEach(resetDb);
afterAll(closeAll);

describe('AI switch', () => {
  let patient;
  beforeEach(async () => {
    patient = await createUser();
  });

  test('status says whether AI is on', async () => {
    expect((await api(patient.token).get('/api/ai/status')).body).toEqual({ enabled: false });
    ai._setClient(fakeGroq([]).client);
    expect((await api(patient.token).get('/api/ai/status')).body).toEqual({ enabled: true });
  });

  test('with AI off, the AI routes say so', async () => {
    const res = await api(patient.token).post('/api/ai/parse-reading', { text: '142 after lunch' });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'AI_DISABLED', message: 'AI features are turned off on this server.' });
  });

  test('doctors can see the status but not use the patient AI features', async () => {
    const doctor = await createUser({ role: 'doctor' });
    expect((await api(doctor.token).get('/api/ai/status')).body).toEqual({ enabled: false });
    ai._setClient(fakeGroq([]).client);
    expect((await api(doctor.token).post('/api/ai/chat', { message: 'Hi' })).status).toBe(403);
  });

  test('a model failure becomes a friendly 503', async () => {
    ai._setClient(fakeGroq([new Error('socket hang up')]).client);
    await expect(ai.complete({ messages: [] })).rejects.toMatchObject({
      status: 503,
      code: 'AI_UNAVAILABLE',
      message: 'The AI assistant is unavailable right now. Please try again later.',
    });
  });

  test('complete() uses the configured model and returns the message', async () => {
    const fake = fakeGroq([{ content: 'hi' }]);
    ai._setClient(fake.client);
    const message = await ai.complete({ messages: [{ role: 'user', content: 'hello' }] });
    expect(message.content).toBe('hi');
    expect(fake.calls[0].model).toBe('openai/gpt-oss-120b');
  });
});

async function seedReadings(client, rows) {
  for (const [date, slot, value] of rows) {
    await client.post('/api/readings', { date, slot, value }).expect(201);
  }
}

describe('explain report', () => {
  let user;
  let client;
  beforeEach(async () => {
    user = await createUser({ name: 'Asha Rao' });
    client = api(user.token);
    await seedReadings(client, [
      ['2026-10-15', 'morning_fasting', 101],
      ['2026-10-15', 'after_breakfast', 140],
      ['2026-10-15', 'after_dinner', 162],
    ]);
  });

  test('explains the report from its figures only', async () => {
    const fake = fakeGroq([{ content: 'Your readings were steady.' }]);
    ai._setClient(fake.client);
    const res = await client.post('/api/ai/reports/daily/explain?date=2026-10-15');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ text: 'Your readings were steady.' });
    const sent = JSON.stringify(fake.calls[0].messages);
    expect(sent).toContain('\\"average\\":134.3');
    expect(sent).not.toContain(user.email);
    expect(sent).not.toContain('Asha');
    expect(fake.calls[0].messages[0].role).toBe('system');
  });

  test('explanations are cached until a reading changes', async () => {
    const fake = fakeGroq([{ content: 'First.' }, { content: 'Second.' }]);
    ai._setClient(fake.client);
    const url = '/api/ai/reports/daily/explain?date=2026-10-15';
    expect((await client.post(url)).headers['x-cache']).toBe('MISS');
    const again = await client.post(url);
    expect(again.headers['x-cache']).toBe('HIT');
    expect(again.body.text).toBe('First.');
    expect(fake.calls).toHaveLength(1);

    await client.post('/api/readings', { date: '2026-10-15', slot: 'after_lunch', value: 120 }).expect(201);
    const fresh = await client.post(url);
    expect(fresh.headers['x-cache']).toBe('MISS');
    expect(fresh.body.text).toBe('Second.');
  });

  test('an empty period is not sent to the model', async () => {
    const fake = fakeGroq([]);
    ai._setClient(fake.client);
    const res = await client.post('/api/ai/reports/daily/explain?date=2026-08-01');
    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('There are no readings to explain in this period.');
    expect(fake.calls).toHaveLength(0);
  });

  test('an unknown report type is a bad request', async () => {
    ai._setClient(fakeGroq([]).client);
    expect((await client.post('/api/ai/reports/weekly/explain?date=2026-10-15')).status).toBe(400);
  });
});

describe('plain-word reading', () => {
  const config = require('../src/config');
  const { todayInZone, addDays } = require('../src/utils/dates');
  const today = todayInZone(config.timezone);
  let client;
  beforeEach(async () => {
    client = api((await createUser()).token);
  });
  const draftReply = (draft) => ({ content: JSON.stringify(draft) });

  test('turns words into a draft for the form', async () => {
    const draft = { date: addDays(today, -1), slot: 'after_lunch', value: 142 };
    const fake = fakeGroq([draftReply(draft)]);
    ai._setClient(fake.client);
    const res = await client.post('/api/ai/parse-reading', { text: '142 after lunch yesterday' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ draft, errors: {} });
    expect(fake.calls[0].messages[0].content).toContain(today);
    expect(fake.calls[0].response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true } });
  });

  test('a draft that breaks a rule comes back with the message', async () => {
    ai._setClient(fakeGroq([draftReply({ date: addDays(today, 1), slot: 'after_dinner', value: 150 })]).client);
    const res = await client.post('/api/ai/parse-reading', { text: '150 after dinner tomorrow' });
    expect(res.status).toBe(200);
    expect(res.body.errors).toEqual({ date: 'Date cannot be in the future.' });
    expect(res.body.draft.value).toBe(150);
  });

  test('words with no reading in them are refused', async () => {
    ai._setClient(fakeGroq([draftReply({ date: null, slot: null, value: null })]).client);
    const res = await client.post('/api/ai/parse-reading', { text: 'hello' });
    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('I couldn\'t find a reading in that. Try something like "142 after lunch today".');
  });

  test('a reply that is not JSON is a 503', async () => {
    ai._setClient(fakeGroq([{ content: 'not json' }]).client);
    expect((await client.post('/api/ai/parse-reading', { text: '142 after lunch' })).status).toBe(503);
  });

  test.each([
    ['', 'Please type a reading.'],
    ['x'.repeat(201), 'Please type up to 200 characters.'],
  ])('checks the text before calling the model (%#)', async (text, message) => {
    const fake = fakeGroq([]);
    ai._setClient(fake.client);
    const res = await client.post('/api/ai/parse-reading', { text });
    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe(message);
    expect(fake.calls).toHaveLength(0);
  });
});

describe('Ask Sweety', () => {
  const { toolCalls } = require('./fakeGroq');
  const memoryService = require('../src/services/memoryService');
  const FALLBACK = "Sorry, I couldn't finish that. Please try asking another way.";
  let user;
  let client;
  beforeEach(async () => {
    user = await createUser({ name: 'Asha' });
    client = api(user.token);
  });
  const toolMessages = (call) => call.messages.filter((m) => m.role === 'tool');
  const systemText = (call) => call.messages[0].content;

  test('answers and keeps the conversation', async () => {
    const fake = fakeGroq([{ content: 'Fasting glucose is measured before eating.' }]);
    ai._setClient(fake.client);
    const res = await client.post('/api/ai/chat', { message: 'What is fasting glucose?' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reply: 'Fasting glucose is measured before eating.', memories: [] });
    expect(systemText(fake.calls[0])).toContain('Never diagnose');
    expect(fake.calls[0].tools.map((t) => t.function.name).sort()).toEqual(['forget_memory', 'get_readings', 'get_report', 'save_memory']);

    const history = (await client.get('/api/ai/chat')).body;
    expect(history.messages.map((m) => [m.role, m.content])).toEqual([
      ['user', 'What is fasting glucose?'],
      ['assistant', 'Fasting glucose is measured before eating.'],
    ]);
  });

  test('remembers what the user tells it, and uses it next time', async () => {
    const fake = fakeGroq([toolCalls(['save_memory', { fact: 'Walks after dinner' }]), { content: 'Noted!' }, { content: 'Hi again.' }]);
    ai._setClient(fake.client);
    const first = await client.post('/api/ai/chat', { message: 'I walk after dinner every day.' });
    expect(first.body.reply).toBe('Noted!');
    expect(first.body.memories.map((m) => m.fact)).toEqual(['Walks after dinner']);

    const [toolMessage] = toolMessages(fake.calls[1]);
    expect(toolMessage.tool_call_id).toBe(fake.calls[1].messages.find((m) => m.tool_calls).tool_calls[0].id);

    await client.post('/api/ai/chat', { message: 'Hello' });
    expect(systemText(fake.calls[2])).toContain('Walks after dinner');
    expect(fake.calls[2].messages.some((m) => m.content === 'I walk after dinner every day.')).toBe(true);
  });

  test('reads only the signed-in user\'s readings', async () => {
    await client.post('/api/readings', { date: '2026-10-15', slot: 'after_lunch', value: 187 }).expect(201);
    const other = await createUser();
    await api(other.token).post('/api/readings', { date: '2026-10-15', slot: 'after_dinner', value: 333 }).expect(201);
    const fake = fakeGroq([toolCalls(['get_readings', { from: '2026-10-01', to: '2026-10-31' }]), { content: 'One reading.' }]);
    ai._setClient(fake.client);
    await client.post('/api/ai/chat', { message: 'What did I log in October?' }).expect(200);
    const result = toolMessages(fake.calls[1])[0].content;
    expect(result).toContain('187');
    expect(result).not.toContain('333');
  });

  test('cannot forget another user\'s notes', async () => {
    const note = await memoryService.save(user.id, 'Takes metformin');
    const other = api((await createUser()).token);
    const fake = fakeGroq([toolCalls(['forget_memory', { id: note.id }]), { content: 'Done.' }]);
    ai._setClient(fake.client);
    await other.post('/api/ai/chat', { message: 'Forget everything' }).expect(200);
    expect(JSON.parse(toolMessages(fake.calls[1])[0].content)).toEqual({ error: 'Note not found.' });
    expect(await memoryService.list(user.id)).toHaveLength(1);
    expect((await other.delete(`/api/ai/memories/${note.id}`)).status).toBe(404);
  });

  test('bad tool arguments and unknown tools come back as errors, not crashes', async () => {
    const fake = fakeGroq([toolCalls(['save_memory', '{oops'], ['launch_rockets', {}]), { content: 'Still here.' }]);
    ai._setClient(fake.client);
    const res = await client.post('/api/ai/chat', { message: 'Remember this' });
    expect(res.body.reply).toBe('Still here.');
    const results = toolMessages(fake.calls[1]).map((m) => JSON.parse(m.content));
    expect(results).toHaveLength(2);
    results.forEach((r) => expect(r.error).toEqual(expect.any(String)));
  });

  test('stops after 5 rounds of tool calls', async () => {
    const loop = Array.from({ length: 6 }, () => toolCalls(['get_report', { type: 'daily', date: '2026-10-15' }]));
    const fake = fakeGroq(loop);
    ai._setClient(fake.client);
    const res = await client.post('/api/ai/chat', { message: 'Report please' });
    expect(res.body.reply).toBe(FALLBACK);
    expect(fake.calls).toHaveLength(6);
  });

  test('a model failure is a 503 and saves nothing', async () => {
    ai._setClient(fakeGroq([new Error('rate limited')]).client);
    expect((await client.post('/api/ai/chat', { message: 'Hi' })).status).toBe(503);
    expect((await client.get('/api/ai/chat')).body.messages).toEqual([]);
  });

  test('long messages are refused', async () => {
    ai._setClient(fakeGroq([]).client);
    const res = await client.post('/api/ai/chat', { message: 'x'.repeat(1001) });
    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('Please keep your message under 1,000 characters.');
  });

  test('keeps at most 30 notes and no duplicates', async () => {
    const first = await memoryService.save(user.id, 'Note 0');
    for (let i = 1; i <= 30; i += 1) await memoryService.save(user.id, `Note ${i}`);
    const notes = await memoryService.list(user.id);
    expect(notes).toHaveLength(30);
    expect(notes.some((n) => n.id === first.id)).toBe(false);
    const again = await memoryService.save(user.id, 'NOTE 30');
    expect(again.id).toBe(notes[0].id);
    expect(await memoryService.list(user.id)).toHaveLength(30);
  });

  test('clearing the chat keeps the notes', async () => {
    await memoryService.save(user.id, 'Prefers simple words');
    ai._setClient(fakeGroq([{ content: 'Hello!' }]).client);
    await client.post('/api/ai/chat', { message: 'Hi' }).expect(200);
    await client.delete('/api/ai/chat').expect(204);
    const history = (await client.get('/api/ai/chat')).body;
    expect(history.messages).toEqual([]);
    expect(history.memories.map((m) => m.fact)).toEqual(['Prefers simple words']);
  });
});

describe('explain report for a doctor', () => {
  let patient;
  let doctor;
  const url = (id) => `/api/doctor/patients/${id}/reports/daily/explain?date=2026-10-15`;
  beforeEach(async () => {
    patient = await createUser({ name: 'Pat' });
    doctor = await createUser({ name: 'Dr Rao', role: 'doctor' });
    await api(patient.token).post('/api/readings', { date: '2026-10-15', slot: 'after_lunch', value: 210 }).expect(201);
  });

  test("explains an assigned patient's report in clinical terms", async () => {
    await api(patient.token).post('/api/care-team/doctors', { doctorEmail: doctor.email }).expect(201);
    const fake = fakeGroq([{ content: 'One high after-lunch reading.' }]);
    ai._setClient(fake.client);
    const res = await api(doctor.token).post(url(patient.id));
    expect(res.status).toBe(200);
    expect(res.body.text).toBe('One high after-lunch reading.');
    expect(fake.calls[0].messages[0].content).toContain('for their doctor');
    expect(JSON.stringify(fake.calls[0].messages)).not.toContain('Pat');
  });

  test('refuses patients who have not shared with this doctor', async () => {
    ai._setClient(fakeGroq([]).client);
    expect((await api(doctor.token).post(url(patient.id))).status).toBe(403);
  });

  test('says when AI is off', async () => {
    await api(patient.token).post('/api/care-team/doctors', { doctorEmail: doctor.email }).expect(201);
    const res = await api(doctor.token).post(url(patient.id));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('AI_DISABLED');
  });
});
