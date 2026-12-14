const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const YAML = require('yaml');
const swaggerUi = require('swagger-ui-express');
const config = require('./config');
const { query } = require('./db/pool');
const cache = require('./services/cache');
const { requireAuth, requireRole } = require('./middleware/auth');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { SLOTS } = require('./utils/slots');
const { todayInZone } = require('./utils/dates');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, exposedHeaders: ['X-Cache'] }));
  app.use(express.json({ limit: '50kb' }));

  if (!config.isTest) {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`));
      next();
    });
  }

  // Liveness/readiness check used by Docker.
  app.get('/api/health', async (req, res) => {
    let db = 'down';
    let cacheStatus = 'down';
    try {
      await query('SELECT 1');
      db = 'up';
    } catch {
      /* reported below */
    }
    try {
      cacheStatus = (await cache.ping()) ? 'up' : 'down';
    } catch {
      /* reported below */
    }
    res.status(db === 'up' ? 200 : 503).json({ status: db === 'up' ? 'ok' : 'degraded', db, cache: { kind: cache.kind(), status: cacheStatus } });
  });

  // Public metadata the client uses to build its form.
  app.get('/api/meta', (req, res) => {
    res.json({ slots: SLOTS.map(({ key, label }) => ({ key, label })), today: todayInZone(config.timezone), timezone: config.timezone });
  });

  // Interactive API documentation at /api/docs
  const spec = YAML.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.yaml'), 'utf8'));
  app.get('/api/openapi.json', (req, res) => res.json(spec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec, { customSiteTitle: 'Sweety API' }));

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/readings', requireAuth, requireRole('patient'), require('./routes/readings'));
  app.use('/api/reports', requireAuth, requireRole('patient'), require('./routes/reports'));
  app.use('/api/care-team', requireAuth, requireRole('patient'), require('./routes/careTeam'));
  app.use('/api/doctor', requireAuth, requireRole('doctor'), require('./routes/doctor'));
  app.use('/api/ai', requireAuth, requireRole('patient'), require('./routes/ai'));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
