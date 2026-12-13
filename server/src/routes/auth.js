const express = require('express');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const userService = require('../services/userService');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

// Slow down password guessing: 20 attempts per 15 minutes per IP (off in tests).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Please try again in a few minutes.' } },
});

router.post('/register', authLimiter, async (req, res) => {
  const user = await userService.register(req.body);
  res.status(201).json({ user, token: signToken(user) });
});

router.post('/login', authLimiter, async (req, res) => {
  const user = await userService.login(req.body);
  res.json({ user, token: signToken(user) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
