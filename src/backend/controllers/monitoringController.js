const { query } = require('../config/db');

async function getMonitoringOverview(req, res, next) {
  try {
    const appsRes = await query('SELECT * FROM applications ORDER BY id ASC');
    const metrics = [];

    for (const app of appsRes.rows) {
      const mRes = await query(
        'SELECT * FROM application_metrics WHERE application_id = $1 ORDER BY id DESC LIMIT 1',
        [app.id]
      );
      const latest = mRes.rows[0] || {
        cpu_usage: 18.4,
        memory_usage: 32.1,
        uptime_percent: 99.9,
        health_status: app.status,
        is_simulated: true,
        recorded_at: new Date().toISOString(),
      };
      metrics.push({
        application_id: app.id,
        application_name: app.name,
        environment: app.environment,
        version: app.version,
        status: app.status,
        cpu_usage: Number(latest.cpu_usage),
        memory_usage: Number(latest.memory_usage),
        uptime_percent: Number(latest.uptime_percent),
        health_status: latest.health_status,
        is_simulated: Boolean(latest.is_simulated),
        recorded_at: latest.recorded_at,
      });
    }

    const historyRes = await query(
      `SELECT m.application_id, a.name AS application_name, m.cpu_usage, m.memory_usage, m.recorded_at
       FROM application_metrics m
       JOIN applications a ON a.id = m.application_id
       ORDER BY m.id DESC
       LIMIT 30`
    );

    const incidentsRes = await query(
      `SELECT d.id AS deployment_id, a.name AS application_name, d.version, d.environment, d.started_at, d.status
       FROM deployments d
       JOIN applications a ON a.id = d.application_id
       WHERE d.status = 'failed'
       ORDER BY d.id DESC
       LIMIT 10`
    );

    return res.json({
      services: metrics,
      telemetryHistory: historyRes.rows.reverse(),
      incidents: incidentsRes.rows,
      note: 'CPU, Memory, and service restart telemetry are simulated for demonstration purposes.',
    });
  } catch (err) {
    return next(err);
  }
}

async function runHealthCheck(req, res, next) {
  try {
    const appsRes = await query('SELECT * FROM applications ORDER BY id ASC');
    const results = [];

    for (const app of appsRes.rows) {
      const cpu = Number((app.status === 'healthy' ? Math.random() * 32 + 12 : Math.random() * 25 + 70).toFixed(2));
      const memory = Number((app.status === 'healthy' ? Math.random() * 35 + 22 : Math.random() * 20 + 75).toFixed(2));
      const uptime = app.status === 'healthy' ? 99.95 : 96.4;

      const inserted = await query(
        `INSERT INTO application_metrics (application_id, cpu_usage, memory_usage, uptime_percent, health_status, is_simulated)
         VALUES ($1, $2, $3, $4, $5, TRUE) RETURNING *`,
        [app.id, cpu, memory, uptime, app.status]
      );
      results.push({
        application_id: app.id,
        application_name: app.name,
        ...inserted.rows[0],
      });
    }

    return res.json({
      checked_at: new Date().toISOString(),
      results,
    });
  } catch (err) {
    return next(err);
  }
}

async function toggleServiceHealth(req, res, next) {
  try {
    const { applicationId } = req.params;
    const { action } = req.body; // 'recover' or 'degrade'
    const appRes = await query('SELECT * FROM applications WHERE id = $1', [applicationId]);
    if (appRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    const app = appRes.rows[0];
    const nextStatus = action === 'degrade' ? 'degraded' : 'healthy';

    await query('UPDATE applications SET status = $1 WHERE id = $2', [nextStatus, app.id]);

    const cpu = nextStatus === 'healthy' ? 21.4 : 88.6;
    const memory = nextStatus === 'healthy' ? 34.2 : 91.3;
    const uptime = nextStatus === 'healthy' ? 99.96 : 95.8;

    await query(
      `INSERT INTO application_metrics (application_id, cpu_usage, memory_usage, uptime_percent, health_status, is_simulated)
       VALUES ($1, $2, $3, $4, $5, TRUE)`,
      [app.id, cpu, memory, uptime, nextStatus]
    );

    return res.json({
      message: `${app.name} is now ${nextStatus}.`,
      application_id: app.id,
      status: nextStatus,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMonitoringOverview,
  runHealthCheck,
  toggleServiceHealth,
};
