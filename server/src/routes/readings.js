const express = require('express');
const readingService = require('../services/readingService');
const { badRequest } = require('../utils/errors');

const router = express.Router();

function readingId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid reading id.');
  return id;
}

// GET /api/readings?page=1&limit=20&from=2026-10-01&to=2026-10-31&slot=after_lunch
router.get('/', async (req, res) => {
  res.json(await readingService.list(req.user.id, req.query));
});

// GET /api/readings/export.csv?from=&to=  -> spreadsheet-friendly download
router.get('/export.csv', async (req, res) => {
  const csv = await readingService.exportCsv(req.user.id, req.query);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="sweety-readings.csv"');
  res.send(csv);
});

router.get('/:id', async (req, res) => {
  res.json({ reading: await readingService.getById(req.user.id, readingId(req)) });
});

router.post('/', async (req, res) => {
  res.status(201).json({ reading: await readingService.create(req.user.id, req.body) });
});

router.put('/:id', async (req, res) => {
  res.json({ reading: await readingService.update(req.user.id, readingId(req), req.body) });
});

router.patch('/:id', async (req, res) => {
  res.json({ reading: await readingService.update(req.user.id, readingId(req), req.body) });
});

router.delete('/:id', async (req, res) => {
  await readingService.remove(req.user.id, readingId(req));
  res.status(204).end();
});

module.exports = router;
