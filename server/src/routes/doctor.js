const express = require('express');
const careTeamService = require('../services/careTeamService');
const reportService = require('../services/reportService');
const readingService = require('../services/readingService');
const aiInsightService = require('../services/aiInsightService');
const ai = require('../ai/client');
const { aiRateLimit } = require('../ai/rateLimit');
const { parseId } = require('../utils/ids');

const router = express.Router();

const patientId = (req) => parseId(req.params.patientId, 'patient');

router.get('/patients', async (req, res) => {
  res.json({ patients: await careTeamService.listPatientsForDoctor(req.user.id) });
});

// Read-only access to an assigned patient's reports and readings.
router.get('/patients/:patientId/reports/summary', async (req, res) => {
  const patient = await careTeamService.assertDoctorCanView(req.user.id, patientId(req));
  res.json({ patient, ...(await reportService.getSummary(patient.id, req.query.date)) });
});

router.get('/patients/:patientId/reports/:type', async (req, res) => {
  const patient = await careTeamService.assertDoctorCanView(req.user.id, patientId(req));
  const { report, cached } = await reportService.getReport(patient.id, req.params.type, req.query.date);
  res.set('X-Cache', cached ? 'HIT' : 'MISS');
  res.json({ patient, report });
});

// AI: explain an assigned patient's report, written for the doctor.
router.post('/patients/:patientId/reports/:type/explain', aiRateLimit, ai.requireAi, async (req, res) => {
  const patient = await careTeamService.assertDoctorCanView(req.user.id, patientId(req));
  const { text, cached } = await aiInsightService.explainReport(patient.id, req.params.type, req.query.date, {
    audience: 'doctor',
  });
  res.set('X-Cache', cached ? 'HIT' : 'MISS');
  res.json({ text });
});

router.get('/patients/:patientId/readings', async (req, res) => {
  const patient = await careTeamService.assertDoctorCanView(req.user.id, patientId(req));
  res.json({ patient, ...(await readingService.list(patient.id, req.query)) });
});

module.exports = router;
