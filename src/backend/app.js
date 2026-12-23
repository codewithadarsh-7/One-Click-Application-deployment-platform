const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { query } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const appRoutes = require('./routes/appRoutes');
const deploymentRoutes = require('./routes/deploymentRoutes');
const logsRoutes = require('./routes/logsRoutes');
const monitoringRoutes = require('./routes/monitoringRoutes');
const rollbackRoutes = require('./routes/rollbackRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json());
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Health check endpoint (public)
app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'LaunchPad API',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      service: 'LaunchPad API',
      database: 'disconnected',
      error: err.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/applications', appRoutes);
app.use('/api/deployments', deploymentRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/rollbacks', rollbackRoutes);
app.use('/api/analytics', analyticsRoutes);

// Serve static frontend
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// Fallback to index.html for non-API routes
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) {
    return next();
  }
  return res.sendFile(path.join(frontendPath, 'index.html'));
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
