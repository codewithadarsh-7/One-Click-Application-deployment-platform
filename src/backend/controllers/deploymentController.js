const { query } = require('../config/db');
const { triggerDeployment } = require('../services/pipelineService');

async function listDeployments(req, res, next) {
  try {
    const { status, environment, application_id: applicationId, search, sort } = req.query;
    const conditions = [];
    const params = [];

    if (status) {
      params.push(status.toLowerCase());
      conditions.push(`d.status = $${params.length}`);
    }
    if (environment) {
      params.push(environment.toLowerCase());
      conditions.push(`d.environment = $${params.length}`);
    }
    if (applicationId) {
      params.push(Number(applicationId));
      conditions.push(`d.application_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      conditions.push(`(LOWER(a.name) LIKE $${params.length} OR LOWER(d.version) LIKE $${params.length})`);
    }

    const orderMap = {
      oldest: 'd.id ASC',
      duration_desc: 'd.duration_ms DESC',
      duration_asc: 'd.duration_ms ASC',
      newest: 'd.id DESC',
    };
    const orderBy = orderMap[sort] || 'd.id DESC';

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT d.*, a.name AS application_name
      FROM deployments d
      JOIN applications a ON a.id = d.application_id
      ${whereClause}
      ORDER BY ${orderBy}
    `;

    const result = await query(sql, params);
    return res.json({ deployments: result.rows });
  } catch (err) {
    return next(err);
  }
}

async function getDeployment(req, res, next) {
  try {
    const { id } = req.params;
    const depRes = await query(
      `SELECT d.*, a.name AS application_name
       FROM deployments d
       JOIN applications a ON a.id = d.application_id
       WHERE d.id = $1`,
      [id]
    );
    if (depRes.rows.length === 0) {
      return res.status(404).json({ error: 'Deployment not found.' });
    }

    const stagesRes = await query(
      'SELECT * FROM pipeline_stages WHERE deployment_id = $1 ORDER BY stage_order ASC',
      [id]
    );
    const logsRes = await query(
      'SELECT * FROM deployment_logs WHERE deployment_id = $1 ORDER BY id ASC',
      [id]
    );

    return res.json({
      deployment: depRes.rows[0],
      stages: stagesRes.rows,
      logs: logsRes.rows,
    });
  } catch (err) {
    return next(err);
  }
}

async function createDeployment(req, res, next) {
  try {
    const { applicationId, version, environment, simulateFailure } = req.body;
    if (!applicationId) {
      return res.status(400).json({ error: 'applicationId is required.' });
    }

    const triggeredBy = req.user ? req.user.username : 'system';
    const result = await triggerDeployment({
      applicationId: Number(applicationId),
      version,
      environment,
      triggeredBy,
      simulateFailure: Boolean(simulateFailure),
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listDeployments,
  getDeployment,
  createDeployment,
};
