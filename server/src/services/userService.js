const bcrypt = require('bcrypt');
const config = require('../config');
const { query } = require('../db/pool');
const { validationError, conflict, unauthorized } = require('../utils/errors');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(row) {
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

function validateRegistration({ name, email, password, role } = {}) {
  const errors = {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!cleanName) errors.name = 'Please enter your name.';
  else if (cleanName.length > 100) errors.name = 'Name can be at most 100 characters.';
  if (!cleanEmail) errors.email = 'Please enter your email.';
  else if (!EMAIL.test(cleanEmail) || cleanEmail.length > 255) errors.email = 'Please enter a valid email address.';
  if (typeof password !== 'string' || password.length < 8) errors.password = 'Password must be at least 8 characters.';
  // bcrypt ignores everything after 72 bytes, and one character can be up to 4 bytes.
  else if (Buffer.byteLength(password) > 72) errors.password = 'Password is too long (72 bytes at most).';
  const cleanRole = role === undefined || role === '' ? 'patient' : role;
  if (!['patient', 'doctor'].includes(cleanRole)) errors.role = 'Role must be patient or doctor.';
  return { errors, value: { name: cleanName, email: cleanEmail, password, role: cleanRole } };
}

async function register(input) {
  const { errors, value } = validateRegistration(input);
  const fields = Object.keys(errors);
  if (fields.length) throw validationError(errors[fields[0]], fields[0], errors);

  const existing = await query('SELECT 1 FROM users WHERE LOWER(email) = $1', [value.email]);
  if (existing.rowCount) {
    throw conflict('An account with this email already exists.', { field: 'email' });
  }
  const passwordHash = await bcrypt.hash(value.password, config.bcryptRounds);
  try {
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role`,
      [value.name, value.email, passwordHash, value.role],
    );
    return publicUser(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw conflict('An account with this email already exists.', { field: 'email' });
    throw err;
  }
}

async function login({ email, password } = {}) {
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    throw validationError('Please enter your email and password.', 'email');
  }
  const { rows } = await query(
    'SELECT id, name, email, role, password_hash FROM users WHERE LOWER(email) = $1',
    [email.trim().toLowerCase()],
  );
  const user = rows[0];
  // Same message for unknown email and wrong password, so accounts can't be discovered.
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) throw unauthorized('Incorrect email or password.');
  return publicUser(user);
}

module.exports = { register, login, publicUser, validateRegistration };
