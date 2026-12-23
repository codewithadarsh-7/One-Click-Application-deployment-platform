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
      incidents: incidentsRes.rows,
      note: 'CPU and Memory metrics are simulated for demonstration purposes.',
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
      const cpu = Number((Math.random() * 35 + 10).toFixed(2));
      const memory = Number((Math.random() * 40 + 20).toFixed(2));
      const uptime = app.status === 'healthy' ? 99.95 : 97.5;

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

module.exports = {
  getMonitoringOverview,
  runHealthCheck,
};
