const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

// Comma-separated list, e.g. "http://localhost:4200,https://gearloop-web.onrender.com".
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:4200')
  .split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);

app.set('trust proxy', 1);
// Photos are loaded cross-origin by the Angular app, so allow that resource policy.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
  exposedHeaders: ['Location']
}));
app.use(express.json({ limit: '100kb' }));

app.get('/', (_req, res) => res.json({ name: 'GearLoop API', health: '/api/health' }));
app.get('/api/health', (_req, res) => {
  const db = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  res.status(db === 'connected' ? 200 : 503).json({ status: db === 'connected' ? 'ok' : 'degraded', db });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/items', require('./routes/itemRoutes'));
app.use('/api/photos', require('./routes/photoRoutes'));
app.use('/api/requests', require('./routes/requestRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
