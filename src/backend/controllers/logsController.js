const { query } = require('../config/db');

async function listLogs(req, res, next) {
  try {
    const { level, deployment_id: deploymentId, application_id: applicationId } = req.query;
    const conditions = [];
    const params = [];

    if (level) {
      params.push(level.toUpperCase());
      conditions.push(`l.level = $${params.length}`);
    }
    if (deploymentId) {
      params.push(Number(deploymentId));
      conditions.push(`l.deployment_id = $${params.length}`);
    }
    if (applicationId) {
      params.push(Number(applicationId));
      conditions.push(`l.application_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT l.*, a.name AS application_name
      FROM deployment_logs l
      JOIN applications a ON a.id = l.application_id
      ${whereClause}
      ORDER BY l.id DESC
      LIMIT 200
    `;

    const result = await query(sql, params);
    return res.json({ logs: result.rows });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listLogs,
};
