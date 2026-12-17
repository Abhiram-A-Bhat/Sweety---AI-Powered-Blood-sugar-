const { rateLimit } = require('express-rate-limit');
const config = require('../config');

// Each AI request costs money and time, so each signed-in user gets 20 a
// minute across all AI routes (patient and doctor ones share this limiter).
const aiRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => String(req.user.id),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many AI requests. Please wait a minute.' } },
});

module.exports = { aiRateLimit };
