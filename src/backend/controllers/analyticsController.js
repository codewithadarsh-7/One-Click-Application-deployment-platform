const { query } = require('../config/db');

async function getAnalytics(req, res, next) {
  try {
    const appsRes = await query('SELECT id, name, status, environment FROM applications');
    const depsRes = await query(
      `SELECT d.id, d.application_id, d.version, d.status, d.environment, d.duration_ms, d.started_at, a.name AS application_name
       FROM deployments d
       JOIN applications a ON a.id = d.application_id
       ORDER BY d.id DESC`
    );

    const applications = appsRes.rows;
    const deployments = depsRes.rows;

    const totalApps = applications.length;
    const runningServices = applications.filter((a) => a.status === 'healthy').length;
    const totalDeployments = deployments.length;
    const successfulDeployments = deployments.filter((d) => d.status === 'success').length;
    const failedDeployments = deployments.filter((d) => d.status === 'failed').length;
    const runningDeployments = deployments.filter((d) => d.status === 'running').length;

    const successRate =
      totalDeployments > 0 ? Number(((successfulDeployments / totalDeployments) * 100).toFixed(1)) : 100;

    const completedWithDuration = deployments.filter((d) => d.duration_ms > 0);
    const avgDurationMs =
      completedWithDuration.length > 0
        ? Math.round(completedWithDuration.reduce((sum, d) => sum + Number(d.duration_ms), 0) / completedWithDuration.length)
        : 0;

    // App-wise deployment counts
    const appCountsMap = {};
    for (const app of applications) {
      appCountsMap[app.name] = { name: app.name, success: 0, failed: 0, total: 0 };
    }
    for (const dep of deployments) {
      if (!appCountsMap[dep.application_name]) {
        appCountsMap[dep.application_name] = { name: dep.application_name, success: 0, failed: 0, total: 0 };
      }
      appCountsMap[dep.application_name].total += 1;
      if (dep.status === 'success') appCountsMap[dep.application_name].success += 1;
      if (dep.status === 'failed') appCountsMap[dep.application_name].failed += 1;
    }

    // Environment breakdown
    const envBreakdown = { development: 0, staging: 0, production: 0 };
    for (const dep of deployments) {
      const env = (dep.environment || 'development').toLowerCase();
      envBreakdown[env] = (envBreakdown[env] || 0) + 1;
    }

    // Duration trend (chronological last 10 deployments)
    const durationTrend = deployments
      .slice(0, 10)
      .reverse()
      .map((d) => ({
        id: d.id,
        label: `#${d.id} (${d.application_name})`,
        duration_ms: Number(d.duration_ms || 0),
        status: d.status,
      }));

    const recentActivity = deployments.slice(0, 8);

    return res.json({
      summary: {
        totalApps,
        runningServices,
        totalDeployments,
        successfulDeployments,
        failedDeployments,
        runningDeployments,
        successRate,
        avgDurationMs,
      },
      appWise: Object.values(appCountsMap),
      envBreakdown,
      durationTrend,
      statusDistribution: {
        success: successfulDeployments,
        failed: failedDeployments,
        running: runningDeployments,
      },
      recentActivity,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAnalytics,
};
