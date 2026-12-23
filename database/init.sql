-- LaunchPad PostgreSQL Database Schema
-- Foundations of DevOps (24BECSE533)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'developer',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  environment VARCHAR(30) NOT NULL DEFAULT 'development',
  version VARCHAR(30) NOT NULL DEFAULT 'v1.0.0',
  status VARCHAR(30) NOT NULL DEFAULT 'healthy',
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_deployed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS deployments (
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
);

CREATE TABLE IF NOT EXISTS pipeline_stages (
  id SERIAL PRIMARY KEY,
  deployment_id INTEGER NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
  stage_order INTEGER NOT NULL,
  stage_name VARCHAR(60) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  duration_ms INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS deployment_logs (
  id SERIAL PRIMARY KEY,
  deployment_id INTEGER NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  level VARCHAR(20) NOT NULL DEFAULT 'INFO',
  stage_name VARCHAR(60),
  message TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS application_metrics (
  id SERIAL PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  cpu_usage NUMERIC(5,2) NOT NULL DEFAULT 0,
  memory_usage NUMERIC(5,2) NOT NULL DEFAULT 0,
  uptime_percent NUMERIC(5,2) NOT NULL DEFAULT 99.90,
  health_status VARCHAR(30) NOT NULL DEFAULT 'healthy',
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rollback_history (
  id SERIAL PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_version VARCHAR(30) NOT NULL,
  to_version VARCHAR(30) NOT NULL,
  target_deployment_id INTEGER REFERENCES deployments(id) ON DELETE SET NULL,
  triggered_by VARCHAR(100) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'success',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_deployments_app_id ON deployments(application_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_stages_dep_id ON pipeline_stages(deployment_id);
CREATE INDEX IF NOT EXISTS idx_logs_dep_id ON deployment_logs(deployment_id);
CREATE INDEX IF NOT EXISTS idx_metrics_app_id ON application_metrics(application_id);
CREATE INDEX IF NOT EXISTS idx_rollback_app_id ON rollback_history(application_id);
