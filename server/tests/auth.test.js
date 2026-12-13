const { pool } = require('../src/db/pool');
const { resetDb, createUser, api, closeAll } = require('./helpers');

beforeEach(resetDb);
afterAll(closeAll);

describe('auth', () => {
  test('registers a user and never stores the plain password', async () => {
    const res = await api().post('/api/auth/register', {
      name: 'Asha',
      email: 'Asha@Example.com',
      password: 'secret123',
    });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Asha', email: 'asha@example.com', role: 'patient' });
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.password_hash).toBeUndefined();

    const { rows } = await pool.query('SELECT password_hash FROM users WHERE email = $1', ['asha@example.com']);
    expect(rows[0].password_hash).not.toBe('secret123');
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/); // bcrypt hash
  });

  test('rejects duplicate emails, ignoring case', async () => {
    await createUser({ email: 'dup@example.com' });
    const res = await api().post('/api/auth/register', { name: 'X', email: 'DUP@example.com', password: 'secret123' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('An account with this email already exists.');
  });

  test('validates registration fields', async () => {
    const res = await api().post('/api/auth/register', { name: '', email: 'bad', password: '123' });
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({
      name: 'Please enter your name.',
      email: 'Please enter a valid email address.',
      password: 'Password must be at least 8 characters.',
    });
  });

  test('logs in with the right password only', async () => {
    const user = await createUser();
    const ok = await api().post('/api/auth/login', { email: user.email, password: user.password });
    expect(ok.status).toBe(200);
    expect(ok.body.user.id).toBe(user.id);

    const wrong = await api().post('/api/auth/login', { email: user.email, password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.message).toBe('Incorrect email or password.');

    const unknown = await api().post('/api/auth/login', { email: 'ghost@example.com', password: 'whatever1' });
    expect(unknown.status).toBe(401);
  });

  test('protected routes need a valid token', async () => {
    expect((await api().get('/api/readings')).status).toBe(401);
    expect((await api('not-a-token').get('/api/readings')).status).toBe(401);
    const user = await createUser();
    const me = await api(user.token).get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(user.email);
  });
});
