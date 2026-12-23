require('dotenv').config();
const app = require('./app');
const { initDatabase, query } = require('./config/db');

const PORT = parseInt(process.env.PORT || '5000', 10);

async function startServer() {
  try {
    await initDatabase();
    console.log('[LaunchPad] Database initialized and seeded.');

    app.listen(PORT, () => {
      console.log(`[LaunchPad] Server running on http://localhost:${PORT}`);
    });

    // Periodic simulated health check every 60 seconds
    setInterval(async () => {
      try {
        const appsRes = await query('SELECT id, status FROM applications');
        for (const a of appsRes.rows) {
          await query(
            `INSERT INTO application_metrics (application_id, cpu_usage, memory_usage, uptime_percent, health_status, is_simulated)
             VALUES ($1, $2, $3, $4, $5, TRUE)`,
            [
              a.id,
              Number((Math.random() * 30 + 12).toFixed(2)),
              Number((Math.random() * 35 + 22).toFixed(2)),
              a.status === 'healthy' ? 99.95 : 97.5,
              a.status,
            ]
          );
        }
      } catch (_err) {
        // Ignore periodic metric errors
      }
    }, 60000);
  } catch (err) {
    console.error('[LaunchPad] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
