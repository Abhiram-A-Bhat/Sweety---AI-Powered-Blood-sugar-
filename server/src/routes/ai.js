const express = require('express');
const ai = require('../ai/client');
const { aiRateLimit } = require('../ai/rateLimit');
const { requireRole } = require('../middleware/auth');
const aiInsightService = require('../services/aiInsightService');
const aiParseService = require('../services/aiParseService');
const chatService = require('../services/chatService');
const memoryService = require('../services/memoryService');

const router = express.Router();

router.use(aiRateLimit);

// Lets the web app decide whether to show any AI controls (patients and doctors).
router.get('/status', (req, res) => {
  res.json({ enabled: ai.isEnabled() });
});

// Everything below is for patients, about their own data, and needs AI on.
// (Doctors explain a patient's report through /api/doctor.)
router.use(requireRole('patient'));
router.use(ai.requireAi);

// POST /api/ai/reports/daily/explain?date=2026-10-15
router.post('/reports/:type/explain', async (req, res) => {
  const { text, cached } = await aiInsightService.explainReport(req.user.id, req.params.type, req.query.date);
  res.set('X-Cache', cached ? 'HIT' : 'MISS');
  res.json({ text });
});

// POST /api/ai/parse-reading { text: "142 after lunch yesterday" } -> { draft, errors }
router.post('/parse-reading', async (req, res) => {
  res.json(await aiParseService.parseReading(req.body && req.body.text));
});

// Ask Sweety: the conversation and what the assistant remembers.
router.get('/chat', async (req, res) => {
  res.json(await chatService.history(req.user.id));
});

router.post('/chat', async (req, res) => {
  res.json(await chatService.send(req.user.id, req.body && req.body.message));
});

router.delete('/chat', async (req, res) => {
  await chatService.clear(req.user.id);
  res.status(204).end();
});

router.delete('/memories/:id', async (req, res) => {
  await memoryService.remove(req.user.id, req.params.id);
  res.status(204).end();
});

module.exports = router;
