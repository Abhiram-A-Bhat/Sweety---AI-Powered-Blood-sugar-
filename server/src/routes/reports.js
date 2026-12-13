const express = require('express');
const reportService = require('../services/reportService');

const router = express.Router();

// GET /api/reports/summary?date=2026-10-15 -> daily, month-to-date and monthly together
router.get('/summary', async (req, res) => {
  res.json(await reportService.getSummary(req.user.id, req.query.date));
});

// GET /api/reports/daily|month-to-date|monthly?date=2026-10-15
router.get('/:type', async (req, res) => {
  const { report, cached } = await reportService.getReport(req.user.id, req.params.type, req.query.date);
  res.set('X-Cache', cached ? 'HIT' : 'MISS');
  res.json({ report });
});

module.exports = router;
