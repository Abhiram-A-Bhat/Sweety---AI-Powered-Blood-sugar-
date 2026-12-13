/**
 * Creates demo accounts with about 2.5 months of sample readings.
 *
 *   Patient: demo@sweety.app   / Demo@1234
 *   Doctor:  doctor@sweety.app / Doctor@1234  (can view the demo patient)
 *
 * Safe to run again: the demo accounts are deleted and recreated.
 */
const bcrypt = require('bcrypt');
const config = require('../src/config');
const { pool } = require('../src/db/pool');
const { migrate } = require('../src/db/migrate');
const { generateReminderLogs } = require('../src/services/reminderService');
const { SLOTS } = require('../src/utils/slots');
const { todayInZone, addDays, previousMonthRange } = require('../src/utils/dates');

const DEMO_PATIENT = { name: 'Demo Patient', email: 'demo@sweety.app', password: 'Demo@1234', role: 'patient' };
const DEMO_DOCTOR = { name: 'Dr. Meera Rao', email: 'doctor@sweety.app', password: 'Doctor@1234', role: 'doctor' };

// Small deterministic random generator so every seed run gives the same data.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Typical ranges for someone with type 2 diabetes who is fairly well controlled.
const BASE = { morning_fasting: [88, 150], after_breakfast: [120, 210], after_lunch: [115, 220], after_dinner: [120, 235] };

async function createUser(client, user) {
  const hash = await bcrypt.hash(user.password, 10);
  const { rows } = await client.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [user.name, user.email, hash, user.role],
  );
  return rows[0].id;
}

async function seed() {
  await migrate({ log: () => {} });
  const today = todayInZone(config.timezone);
  // Start about a month before the 1st of last month, so the month-to-date
  // and monthly (previous month) reports both have full data.
  const firstDay = addDays(previousMonthRange(today).start, -30);
  const random = mulberry32(2026);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM users WHERE LOWER(email) = ANY($1)', [[DEMO_PATIENT.email, DEMO_DOCTOR.email]]);
    const patientId = await createUser(client, DEMO_PATIENT);
    const doctorId = await createUser(client, DEMO_DOCTOR);
    await client.query('INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2)', [doctorId, patientId]);

    let count = 0;
    for (let day = firstDay; day <= today; day = addDays(day, 1)) {
      // Leave today partly filled and skip a few slots on other days, so the
      // reminders and "fewer than 4 readings" states have something to show.
      const isToday = day === today;
      for (const slot of SLOTS) {
        if (isToday && slot.order > 2) continue;
        if (!isToday && random() < 0.12) continue;
        const [lo, hi] = BASE[slot.key];
        let value = Math.round(lo + random() * (hi - lo));
        if (random() < 0.03) value = 62 + Math.round(random() * 6); // an occasional low
        const note = random() < 0.06 ? ['Skipped walk', 'Festival sweets', 'Long walk after dinner', 'Felt shaky'][Math.floor(random() * 4)] : null;
        await client.query(
          'INSERT INTO readings (user_id, reading_date, slot, value, note) VALUES ($1, $2, $3, $4, $5)',
          [patientId, day, slot.key, value, note],
        );
        count += 1;
      }
    }
    await client.query('COMMIT');

    // A few reminder log entries for the last days, as the daily job would write.
    for (let i = 1; i <= 7; i += 1) await generateReminderLogs(addDays(today, -i));

    console.log(`Seeded ${count} readings from ${firstDay} to ${today}.`);
    console.log(`Patient login: ${DEMO_PATIENT.email} / ${DEMO_PATIENT.password}`);
    console.log(`Doctor login:  ${DEMO_DOCTOR.email} / ${DEMO_DOCTOR.password}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

seed()
  .catch((err) => {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
