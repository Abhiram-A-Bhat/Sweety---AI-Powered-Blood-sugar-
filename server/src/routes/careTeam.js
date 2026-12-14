const express = require('express');
const careTeamService = require('../services/careTeamService');
const reminderService = require('../services/reminderService');
const { parseId } = require('../utils/ids');

const router = express.Router();

// Patient side of the doctor role: who can see my reports.
router.get('/doctors', async (req, res) => {
  res.json({ doctors: await careTeamService.listDoctorsForPatient(req.user.id) });
});

router.post('/doctors', async (req, res) => {
  const doctor = await careTeamService.addDoctor(req.user.id, req.body && req.body.doctorEmail);
  res.status(201).json({ doctor });
});

router.delete('/doctors/:doctorId', async (req, res) => {
  await careTeamService.removeDoctor(req.user.id, parseId(req.params.doctorId, 'doctor'));
  res.status(204).end();
});

// Reminder log written by the background job.
router.get('/reminders', async (req, res) => {
  res.json({ reminders: await reminderService.listForUser(req.user.id) });
});

module.exports = router;
