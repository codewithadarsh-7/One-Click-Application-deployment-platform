-- LaunchPad Seed Data
-- Note: Default admin password hash corresponds to 'Admin@123' (bcrypt)
-- This is for local/demo use only.

INSERT INTO users (username, email, password_hash, role)
VALUES (
  'admin',
  'admin@launchpad.dev',
  '$2a$10$8K1p/a0dL1LXMIgoEDFrwOfMQ1k8Y7oQ9h7x4Q5y9G8vN6wK3xJ2y',
  'admin'
) ON CONFLICT (email) DO NOTHING;

INSERT INTO applications (name, description, environment, version, status, owner_id, last_deployed_at)
SELECT 'auth-service', 'OAuth2 & JWT authentication microservice', 'production', 'v2.4.1', 'healthy', 1, NOW() - INTERVAL '2 hours'
WHERE NOT EXISTS (SELECT 1 FROM applications WHERE name = 'auth-service');

INSERT INTO applications (name, description, environment, version, status, owner_id, last_deployed_at)
SELECT 'billing-api', 'Subscription & invoice processing service', 'staging', 'v1.9.0', 'healthy', 1, NOW() - INTERVAL '1 day'
WHERE NOT EXISTS (SELECT 1 FROM applications WHERE name = 'billing-api');

INSERT INTO applications (name, description, environment, version, status, owner_id, last_deployed_at)
SELECT 'analytics-worker', 'Real-time event stream aggregator', 'development', 'v0.8.3', 'degraded', 1, NOW() - INTERVAL '3 days'
WHERE NOT EXISTS (SELECT 1 FROM applications WHERE name = 'analytics-worker');
