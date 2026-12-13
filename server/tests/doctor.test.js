const { resetDb, createUser, api, closeAll } = require('./helpers');

beforeEach(resetDb);
afterAll(closeAll);

describe('doctor role', () => {
  let patient;
  let doctor;
  beforeEach(async () => {
    patient = await createUser({ name: 'Pat' });
    doctor = await createUser({ name: 'Dr Rao', role: 'doctor' });
    await api(patient.token).post('/api/readings', { date: '2026-10-15', slot: 'after_lunch', value: 150 }).expect(201);
  });

  test('a doctor sees nothing until the patient shares', async () => {
    const res = await api(doctor.token).get('/api/doctor/patients');
    expect(res.body.patients).toEqual([]);
    const report = await api(doctor.token).get(`/api/doctor/patients/${patient.id}/reports/daily?date=2026-10-15`);
    expect(report.status).toBe(403);
  });

  test('after sharing, the doctor can view reports and readings (read-only)', async () => {
    const add = await api(patient.token).post('/api/care-team/doctors', { doctorEmail: doctor.email.toUpperCase() });
    expect(add.status).toBe(201);
    expect(add.body.doctor.name).toBe('Dr Rao');

    const patients = (await api(doctor.token).get('/api/doctor/patients')).body.patients;
    expect(patients).toHaveLength(1);
    expect(patients[0]).toMatchObject({ id: patient.id, name: 'Pat', totalReadings: 1, lastReadingDate: '2026-10-15' });

    const report = await api(doctor.token).get(`/api/doctor/patients/${patient.id}/reports/daily?date=2026-10-15`);
    expect(report.status).toBe(200);
    expect(report.body.report.stats.highest).toBe(150);

    const summary = await api(doctor.token).get(`/api/doctor/patients/${patient.id}/reports/summary?date=2026-10-15`);
    expect(summary.body.patient.name).toBe('Pat');

    const readings = await api(doctor.token).get(`/api/doctor/patients/${patient.id}/readings`);
    expect(readings.body.data).toHaveLength(1);

    // Doctors cannot use patient endpoints to write readings.
    expect((await api(doctor.token).post('/api/readings', { date: '2026-10-15', slot: 'after_dinner', value: 120 })).status).toBe(403);
  });

  test('patients cannot use doctor endpoints', async () => {
    expect((await api(patient.token).get('/api/doctor/patients')).status).toBe(403);
  });

  test('only doctor accounts can be added, and only once', async () => {
    const other = await createUser();
    expect((await api(patient.token).post('/api/care-team/doctors', { doctorEmail: other.email })).status).toBe(404);
    expect((await api(patient.token).post('/api/care-team/doctors', { doctorEmail: '' })).status).toBe(422);
    await api(patient.token).post('/api/care-team/doctors', { doctorEmail: doctor.email }).expect(201);
    expect((await api(patient.token).post('/api/care-team/doctors', { doctorEmail: doctor.email })).status).toBe(409);
  });

  test('a patient can stop sharing', async () => {
    await api(patient.token).post('/api/care-team/doctors', { doctorEmail: doctor.email }).expect(201);
    expect((await api(patient.token).get('/api/care-team/doctors')).body.doctors).toHaveLength(1);
    await api(patient.token).delete(`/api/care-team/doctors/${doctor.id}`).expect(204);
    const report = await api(doctor.token).get(`/api/doctor/patients/${patient.id}/reports/daily?date=2026-10-15`);
    expect(report.status).toBe(403);
  });
});
