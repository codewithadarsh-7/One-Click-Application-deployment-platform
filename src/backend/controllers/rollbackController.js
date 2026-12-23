const { query } = require('../config/db');

async function listRollbackHistory(req, res, next) {
  try {
    const result = await query(
      `SELECT r.*, a.name AS application_name
       FROM rollback_history r
       JOIN applications a ON a.id = r.application_id
       ORDER BY r.id DESC`
    );
    return res.json({ rollbacks: result.rows });
  } catch (err) {
    return next(err);
  }
}

async function getRollbackCandidates(req, res, next) {
  try {
    const { applicationId } = req.params;
    const result = await query(
      `SELECT id, version, environment, started_at, completed_at, triggered_by
       FROM deployments
       WHERE application_id = $1 AND status = 'success'
       ORDER BY id DESC
       LIMIT 15`,
      [applicationId]
    );
    return res.json({ candidates: result.rows });
  } catch (err) {
    return next(err);
  }
}

async function executeRollback(req, res, next) {
  try {
    const { applicationId, targetDeploymentId, notes } = req.body;
    if (!applicationId || !targetDeploymentId) {
      return res.status(400).json({ error: 'applicationId and targetDeploymentId are required.' });
    }

    const appRes = await query('SELECT * FROM applications WHERE id = $1', [applicationId]);
    if (appRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    const app = appRes.rows[0];

    const targetRes = await query(
      `SELECT * FROM deployments WHERE id = $1 AND application_id = $2 AND status = 'success'`,
      [targetDeploymentId, applicationId]
    );
    if (targetRes.rows.length === 0) {
      return res.status(404).json({ error: 'Target successful deployment not found for this application.' });
    }
    const target = targetRes.rows[0];
    const triggeredBy = req.user ? req.user.username : 'system';

    await query(
      `UPDATE applications
       SET version = $1, environment = $2, status = 'healthy', last_deployed_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [target.version, target.environment, app.id]
    );

    const rbRes = await query(
      `INSERT INTO rollback_history (application_id, from_version, to_version, target_deployment_id, triggered_by, status, notes)
       VALUES ($1, $2, $3, $4, $5, 'success', $6) RETURNING *`,
      [
        app.id,
        app.version,
        target.version,
        target.id,
        triggeredBy,
        notes || `Rolled back ${app.name} from ${app.version} to ${target.version}`,
      ]
    );

    await query(
      `INSERT INTO deployment_logs (deployment_id, application_id, level, stage_name, message)
       VALUES ($1, $2, 'WARN', 'Rollback', $3)`,
      [
        target.id,
        app.id,
        `Rollback executed by ${triggeredBy}: ${app.name} reverted from ${app.version} to ${target.version}.`,
      ]
    );

    return res.status(201).json({
      message: `Successfully rolled back ${app.name} to ${target.version}.`,
      rollback: rbRes.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listRollbackHistory,
  getRollbackCandidates,
  executeRollback,
};
