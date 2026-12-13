const { query } = require('../db/pool');
const { validationError, notFound, conflict, forbidden } = require('../utils/errors');

/**
 * Doctor role. A patient adds their doctor by the doctor's email address,
 * which gives that doctor read-only access to the patient's readings and
 * reports. The patient can remove the doctor at any time.
 */

async function listDoctorsForPatient(patientId) {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, dp.created_at AS "sharedSince"
     FROM doctor_patients dp JOIN users u ON u.id = dp.doctor_id
     WHERE dp.patient_id = $1 ORDER BY u.name`,
    [patientId],
  );
  return rows;
}

async function addDoctor(patientId, doctorEmail) {
  const email = typeof doctorEmail === 'string' ? doctorEmail.trim().toLowerCase() : '';
  if (!email) throw validationError("Please enter your doctor's email.", 'doctorEmail');
  const { rows } = await query(`SELECT id, name, email, role FROM users WHERE LOWER(email) = $1`, [email]);
  const doctor = rows[0];
  if (!doctor || doctor.role !== 'doctor') {
    throw notFound('No doctor account was found with that email.');
  }
  const result = await query(
    `INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [doctor.id, patientId],
  );
  if (!result.rowCount) throw conflict('This doctor can already see your reports.');
  return { id: doctor.id, name: doctor.name, email: doctor.email };
}

async function removeDoctor(patientId, doctorId) {
  const { rowCount } = await query('DELETE FROM doctor_patients WHERE patient_id = $1 AND doctor_id = $2', [
    patientId,
    doctorId,
  ]);
  if (!rowCount) throw notFound('That doctor is not on your care team.');
}

async function listPatientsForDoctor(doctorId) {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, dp.created_at AS "sharedSince",
            (SELECT MAX(reading_date) FROM readings r WHERE r.user_id = u.id) AS "lastReadingDate",
            (SELECT COUNT(*) FROM readings r WHERE r.user_id = u.id) AS "totalReadings"
     FROM doctor_patients dp JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 ORDER BY u.name`,
    [doctorId],
  );
  return rows;
}

/** Throws 403 unless the patient is assigned to this doctor. */
async function assertDoctorCanView(doctorId, patientId) {
  const { rowCount } = await query('SELECT 1 FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2', [
    doctorId,
    patientId,
  ]);
  if (!rowCount) throw forbidden('This patient is not assigned to you.');
  const { rows } = await query('SELECT id, name, email FROM users WHERE id = $1', [patientId]);
  return rows[0];
}

module.exports = { listDoctorsForPatient, addDoctor, removeDoctor, listPatientsForDoctor, assertDoctorCanView };
