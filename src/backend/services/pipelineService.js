const { query } = require('../config/db');

const PIPELINE_STAGES = [
  'Source Code',
  'Build',
  'Automated Testing',
  'Artifact Creation',
  'Deployment',
  'Health Check',
];

const STAGE_LOGS = {
  'Source Code': [
    'Checking out predefined application repository snapshot...',
    'Verified commit signature and branch state.',
  ],
  Build: [
    'Installing locked dependencies and compiling application bundle...',
    'Build completed with zero warnings.',
  ],
  'Automated Testing': [
    'Executing unit and integration test suite...',
    'All 24 test cases passed.',
  ],
  'Artifact Creation': [
    'Packaging immutable container image artifact...',
    'Artifact tagged and checksum verified.',
  ],
  Deployment: [
    'Provisioning target environment and rolling out new revision...',
    'Traffic shifted to new revision.',
  ],
  'Health Check': [
    'Probing /api/health endpoint for readiness...',
    'Service responded 200 OK. Deployment verified.',
  ],
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function addLog(deploymentId, applicationId, level, stageName, message) {
  await query(
    `INSERT INTO deployment_logs (deployment_id, application_id, level, stage_name, message)
     VALUES ($1, $2, $3, $4, $5)`,
    [deploymentId, applicationId, level, stageName, message]
  );
}

async function runPipelineWorkflow(deploymentId, application, version, environment, simulateFailure) {
  const stepDelay = process.env.NODE_ENV === 'test' ? 15 : 850;
  let totalDuration = 0;

  try {
    const stagesRes = await query(
      'SELECT * FROM pipeline_stages WHERE deployment_id = $1 ORDER BY stage_order ASC',
      [deploymentId]
    );
    const stages = stagesRes.rows;

    for (const stage of stages) {
      const stageStart = Date.now();
      await query(
        `UPDATE pipeline_stages SET status = 'running', started_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [stage.id]
      );

      const logs = STAGE_LOGS[stage.stage_name] || [`Executing ${stage.stage_name}...`];
      await addLog(deploymentId, application.id, 'INFO', stage.stage_name, `[${stage.stage_name}] ${logs[0]}`);

      await sleep(stepDelay);

      if (simulateFailure && stage.stage_name === 'Automated Testing') {
        const durationMs = Math.max(Date.now() - stageStart, 320);
        totalDuration += durationMs;
        const errMsg = 'Test suite failed: Expected HTTP 200 on /api/health but received 503 Service Unavailable.';

        await query(
          `UPDATE pipeline_stages
           SET status = 'failed', duration_ms = $1, error_message = $2, completed_at = CURRENT_TIMESTAMP
           WHERE id = $3`,
          [durationMs, errMsg, stage.id]
        );
        await query(
          `UPDATE pipeline_stages
           SET status = 'skipped'
           WHERE deployment_id = $1 AND stage_order > $2`,
          [deploymentId, stage.stage_order]
        );
        await addLog(deploymentId, application.id, 'ERROR', stage.stage_name, errMsg);
        await addLog(
          deploymentId,
          application.id,
          'WARN',
          stage.stage_name,
          'Pipeline halted. Remaining stages skipped to protect target environment.'
        );

        await query(
          `UPDATE deployments
           SET status = 'failed', duration_ms = $1, completed_at = CURRENT_TIMESTAMP
           WHERE id = $2`,
          [totalDuration, deploymentId]
        );
        await query(`UPDATE applications SET status = 'degraded' WHERE id = $1`, [application.id]);
        return;
      }

      const durationMs = Math.max(Date.now() - stageStart, 250);
      totalDuration += durationMs;

      await query(
        `UPDATE pipeline_stages
         SET status = 'success', duration_ms = $1, completed_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [durationMs, stage.id]
      );
      if (logs[1]) {
        await addLog(deploymentId, application.id, 'INFO', stage.stage_name, `[${stage.stage_name}] ${logs[1]}`);
      }
    }

    await query(
      `UPDATE deployments
       SET status = 'success', duration_ms = $1, completed_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [totalDuration, deploymentId]
    );
    await query(
      `UPDATE applications
       SET version = $1, environment = $2, status = 'healthy', last_deployed_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [version, environment, application.id]
    );
    await query(
      `INSERT INTO application_metrics (application_id, cpu_usage, memory_usage, uptime_percent, health_status, is_simulated)
       VALUES ($1, $2, $3, 99.98, 'healthy', TRUE)`,
      [application.id, (Math.random() * 25 + 15).toFixed(2), (Math.random() * 30 + 25).toFixed(2)]
    );
  } catch (err) {
    await addLog(deploymentId, application.id, 'ERROR', 'Pipeline', `Unexpected pipeline error: ${err.message}`);
    await query(
      `UPDATE deployments SET status = 'failed', completed_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [deploymentId]
    );
  }
}

async function triggerDeployment({ applicationId, version, environment, triggeredBy, simulateFailure = false }) {
  const appRes = await query('SELECT * FROM applications WHERE id = $1', [applicationId]);
  if (appRes.rows.length === 0) {
    const error = new Error('Application not found.');
    error.statusCode = 404;
    throw error;
  }

  const application = appRes.rows[0];
  const targetVersion = (version || application.version || 'v1.0.0').trim();
  const targetEnv = (environment || application.environment || 'development').toLowerCase();

  const depRes = await query(
    `INSERT INTO deployments (application_id, version, environment, status, triggered_by, simulate_failure, started_at)
     VALUES ($1, $2, $3, 'running', $4, $5, CURRENT_TIMESTAMP) RETURNING *`,
    [application.id, targetVersion, targetEnv, triggeredBy, Boolean(simulateFailure)]
  );
  const deployment = depRes.rows[0];

  for (let i = 0; i < PIPELINE_STAGES.length; i++) {
    await query(
      `INSERT INTO pipeline_stages (deployment_id, stage_order, stage_name, status)
       VALUES ($1, $2, $3, 'pending')`,
      [deployment.id, i + 1, PIPELINE_STAGES[i]]
    );
  }

  await addLog(
    deployment.id,
    application.id,
    'INFO',
    'Source Code',
    `Deployment #${deployment.id} triggered by ${triggeredBy} for ${application.name} (${targetVersion} -> ${targetEnv}).`
  );

  // Run workflow asynchronously so the API responds immediately with the running deployment
  setImmediate(() => {
    runPipelineWorkflow(deployment.id, application, targetVersion, targetEnv, Boolean(simulateFailure));
  });

  const stagesRes = await query(
    'SELECT * FROM pipeline_stages WHERE deployment_id = $1 ORDER BY stage_order ASC',
    [deployment.id]
  );

  return { deployment, stages: stagesRes.rows };
}

module.exports = {
  PIPELINE_STAGES,
  triggerDeployment,
};
