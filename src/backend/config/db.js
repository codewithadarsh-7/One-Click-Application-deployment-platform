const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
require('dotenv').config();

let pool;

function createPool() {
  if (process.env.NODE_ENV === 'test' || process.env.USE_IN_MEMORY_DB === 'true') {
    const { newDb } = require('pg-mem');
    const mem = newDb({ autoCreateForeignKeyIndices: true });
    const pgMem = mem.adapters.createPg();
    return new pgMem.Pool();
  }

  if (process.env.DATABASE_URL) {
    return new Pool({ connectionString: process.env.DATABASE_URL });
  }

  return new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'launchpad',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
}

function getPool() {
  if (!pool) {
    pool = createPool();
  }
  return pool;
}

async function query(text, params) {
  const activePool = getPool();
  return activePool.query(text, params);
}

async function initDatabase() {
  const db = getPool();

  const schemaStatements = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      email VARCHAR(120) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'developer',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS applications (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      description TEXT,
      environment VARCHAR(30) NOT NULL DEFAULT 'development',
      version VARCHAR(30) NOT NULL DEFAULT 'v1.0.0',
      status VARCHAR(30) NOT NULL DEFAULT 'healthy',
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      last_deployed_at TIMESTAMP WITH TIME ZONE
    )`,
    `CREATE TABLE IF NOT EXISTS deployments (
      id SERIAL PRIMARY KEY,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      version VARCHAR(30) NOT NULL,
      environment VARCHAR(30) NOT NULL DEFAULT 'development',
      status VARCHAR(30) NOT NULL DEFAULT 'pending',
      triggered_by VARCHAR(100) NOT NULL,
      simulate_failure BOOLEAN NOT NULL DEFAULT FALSE,
      duration_ms INTEGER DEFAULT 0,
      started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMP WITH TIME ZONE
    )`,
    `CREATE TABLE IF NOT EXISTS pipeline_stages (
      id SERIAL PRIMARY KEY,
      deployment_id INTEGER NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
      stage_order INTEGER NOT NULL,
      stage_name VARCHAR(60) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'pending',
      duration_ms INTEGER DEFAULT 0,
      error_message TEXT,
      started_at TIMESTAMP WITH TIME ZONE,
      completed_at TIMESTAMP WITH TIME ZONE
    )`,
    `CREATE TABLE IF NOT EXISTS deployment_logs (
      id SERIAL PRIMARY KEY,
      deployment_id INTEGER NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      level VARCHAR(20) NOT NULL DEFAULT 'INFO',
      stage_name VARCHAR(60),
      message TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS application_metrics (
      id SERIAL PRIMARY KEY,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      cpu_usage NUMERIC(5,2) NOT NULL DEFAULT 0,
      memory_usage NUMERIC(5,2) NOT NULL DEFAULT 0,
      uptime_percent NUMERIC(5,2) NOT NULL DEFAULT 99.90,
      health_status VARCHAR(30) NOT NULL DEFAULT 'healthy',
      is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
      recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS rollback_history (
      id SERIAL PRIMARY KEY,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      from_version VARCHAR(30) NOT NULL,
      to_version VARCHAR(30) NOT NULL,
      target_deployment_id INTEGER REFERENCES deployments(id) ON DELETE SET NULL,
      triggered_by VARCHAR(100) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'success',
      notes TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,
  ];

  for (const stmt of schemaStatements) {
    await db.query(stmt);
  }

  // Seed demo admin user
  const existingAdmin = await db.query('SELECT id FROM users WHERE email = $1', ['admin@launchpad.dev']);
  let adminId;
  if (existingAdmin.rows.length === 0) {
    const hash = await bcrypt.hash('Admin@123', 10);
    const res = await db.query(
      'INSERT INTO users (username, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
      ['admin', 'admin@launchpad.dev', hash, 'admin']
    );
    adminId = res.rows[0].id;
  } else {
    adminId = existingAdmin.rows[0].id;
  }

  // Seed sample applications if empty
  const existingApps = await db.query('SELECT id FROM applications LIMIT 1');
  if (existingApps.rows.length === 0) {
    const sampleApps = [
      ['auth-service', 'OAuth2 & JWT authentication microservice', 'production', 'v2.4.1', 'healthy'],
      ['billing-api', 'Subscription & invoice processing service', 'staging', 'v1.9.0', 'healthy'],
      ['analytics-worker', 'Real-time event stream aggregator', 'development', 'v0.8.3', 'degraded'],
    ];

    for (const [name, description, environment, version, status] of sampleApps) {
      const appRes = await db.query(
        `INSERT INTO applications (name, description, environment, version, status, owner_id, last_deployed_at)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP) RETURNING id`,
        [name, description, environment, version, status, adminId]
      );
      const appId = appRes.rows[0].id;

      // Seed initial metrics
      await db.query(
        `INSERT INTO application_metrics (application_id, cpu_usage, memory_usage, uptime_percent, health_status, is_simulated)
         VALUES ($1, $2, $3, $4, $5, TRUE)`,
        [appId, (Math.random() * 35 + 15).toFixed(2), (Math.random() * 40 + 25).toFixed(2), status === 'healthy' ? 99.95 : 97.40, status]
      );

      // Seed an initial deployment record
      const depRes = await db.query(
        `INSERT INTO deployments (application_id, version, environment, status, triggered_by, simulate_failure, duration_ms, started_at, completed_at)
         VALUES ($1, $2, $3, $4, $5, FALSE, $6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING id`,
        [appId, version, environment, status === 'healthy' ? 'success' : 'failed', 'admin', 4200]
      );
      const depId = depRes.rows[0].id;

      const stages = ['Source Code', 'Build', 'Automated Testing', 'Artifact Creation', 'Deployment', 'Health Check'];
      for (let i = 0; i < stages.length; i++) {
        const stageStatus = status === 'healthy' ? 'success' : (i < 2 ? 'success' : i === 2 ? 'failed' : 'pending');
        await db.query(
          `INSERT INTO pipeline_stages (deployment_id, stage_order, stage_name, status, duration_ms, error_message, started_at, completed_at)
           VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [depId, i + 1, stages[i], stageStatus, 650, stageStatus === 'failed' ? 'AssertionError: Expected status 200 but received 503' : null]
        );
      }

      await db.query(
        `INSERT INTO deployment_logs (deployment_id, application_id, level, stage_name, message)
         VALUES ($1, $2, $3, $4, $5)`,
        [depId, appId, status === 'healthy' ? 'INFO' : 'ERROR', status === 'healthy' ? 'Health Check' : 'Automated Testing',
         status === 'healthy' ? `Initial deployment of ${name} (${version}) succeeded.` : `Initial deployment of ${name} (${version}) failed at Automated Testing.`]
      );
    }
  }
}

module.exports = {
  getPool,
  query,
  initDatabase,
};
