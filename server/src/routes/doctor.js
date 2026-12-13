const express = require('express');
const careTeamService = require('../services/careTeamService');
const reportService = require('../services/reportService');
const readingService = require('../services/readingService');
const { badRequest } = require('../utils/errors');

const router = express.Router();

function patientId(req) {
  const id = Number(req.params.patientId);
  if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid patient id.');
  return id;
}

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

router.get('/patients/:patientId/readings', async (req, res) => {
  const patient = await careTeamService.assertDoctorCanView(req.user.id, patientId(req));
  res.json({ patient, ...(await readingService.list(patient.id, req.query)) });
});

module.exports = router;
