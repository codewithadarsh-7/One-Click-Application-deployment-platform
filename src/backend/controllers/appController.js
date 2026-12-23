const { query } = require('../config/db');
const { triggerDeployment } = require('../services/pipelineService');

const VALID_ENVIRONMENTS = ['development', 'staging', 'production'];

async function listApplications(req, res, next) {
  try {
    const result = await query('SELECT * FROM applications ORDER BY id DESC');
    return res.json({ applications: result.rows });
  } catch (err) {
    return next(err);
  }
}

async function getApplication(req, res, next) {
  try {
    const { id } = req.params;
    const result = await query('SELECT * FROM applications WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    return res.json({ application: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function createApplication(req, res, next) {
  try {
    const { name, description, environment = 'development', version = 'v1.0.0' } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Application name is required.' });
    }
    const env = environment.toLowerCase();
    if (!VALID_ENVIRONMENTS.includes(env)) {
      return res.status(400).json({ error: `Environment must be one of: ${VALID_ENVIRONMENTS.join(', ')}` });
    }

    const result = await query(
      `INSERT INTO applications (name, description, environment, version, status, owner_id)
       VALUES ($1, $2, $3, $4, 'healthy', $5) RETURNING *`,
      [name.trim(), (description || '').trim(), env, version.trim(), req.user ? req.user.id : null]
    );

    const app = result.rows[0];
    await query(
      `INSERT INTO application_metrics (application_id, cpu_usage, memory_usage, uptime_percent, health_status, is_simulated)
       VALUES ($1, $2, $3, 100.00, 'healthy', TRUE)`,
      [app.id, 12.5, 28.0]
    );

    return res.status(201).json({ application: app });
  } catch (err) {
    return next(err);
  }
}

async function updateApplication(req, res, next) {
  try {
    const { id } = req.params;
    const { name, description, environment, version, status } = req.body;

    const existing = await query('SELECT * FROM applications WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    const current = existing.rows[0];
    const nextEnv = environment ? environment.toLowerCase() : current.environment;
    if (!VALID_ENVIRONMENTS.includes(nextEnv)) {
      return res.status(400).json({ error: `Environment must be one of: ${VALID_ENVIRONMENTS.join(', ')}` });
    }

    const result = await query(
      `UPDATE applications
       SET name = $1, description = $2, environment = $3, version = $4, status = $5
       WHERE id = $6 RETURNING *`,
      [
        name !== undefined ? name.trim() : current.name,
        description !== undefined ? description.trim() : current.description,
        nextEnv,
        version !== undefined ? version.trim() : current.version,
        status !== undefined ? status : current.status,
        id,
      ]
    );

    return res.json({ application: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function deleteApplication(req, res, next) {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM applications WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    return res.json({ message: 'Application deleted successfully.', id: Number(id) });
  } catch (err) {
    return next(err);
  }
}

async function promoteApplication(req, res, next) {
  try {
    const { id } = req.params;
    const { targetEnvironment } = req.body;
    const env = (targetEnvironment || '').toLowerCase();
    if (!VALID_ENVIRONMENTS.includes(env)) {
      return res.status(400).json({ error: `targetEnvironment must be one of: ${VALID_ENVIRONMENTS.join(', ')}` });
    }

    const existing = await query('SELECT * FROM applications WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    const app = existing.rows[0];
    const triggeredBy = req.user ? req.user.username : 'system';
    const result = await triggerDeployment({
      applicationId: app.id,
      version: app.version,
      environment: env,
      triggeredBy,
      simulateFailure: false,
    });

    return res.status(201).json({
      message: `Promoting ${app.name} (${app.version}) to ${env}`,
      ...result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listApplications,
  getApplication,
  createApplication,
  updateApplication,
  deleteApplication,
  promoteApplication,
};
