const request = require('supertest');
const app = require('../src/backend/app');
const { initDatabase } = require('../src/backend/config/db');

let authToken;
let createdAppId;
let successfulDeploymentId;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await initDatabase();
});

describe('LaunchPad REST API Tests', () => {
  test('1. GET /api/health returns 200 OK with database connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  test('2. POST /api/auth/login authenticates demo admin and returns JWT', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@launchpad.dev', password: 'Admin@123' });

    expect(res.statusCode).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('admin@launchpad.dev');
    authToken = res.body.token;
  });

  test('3. POST /api/applications creates a new application', async () => {
    const res = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'test-microservice',
        description: 'Automated test service',
        environment: 'development',
        version: 'v1.0.0',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.application).toBeDefined();
    expect(res.body.application.name).toBe('test-microservice');
    createdAppId = res.body.application.id;
  });

  test('4. POST /api/deployments triggers controlled 6-stage pipeline and succeeds', async () => {
    const res = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        applicationId: createdAppId,
        version: 'v1.0.1',
        environment: 'development',
        simulateFailure: false,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.deployment).toBeDefined();
    expect(res.body.stages).toHaveLength(6);
    successfulDeploymentId = res.body.deployment.id;

    await new Promise((r) => setTimeout(r, 250));
    const detail = await request(app)
      .get(`/api/deployments/${successfulDeploymentId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(detail.statusCode).toBe(200);
    expect(detail.body.deployment.status).toBe('success');
  });

  test('5. POST /api/deployments with simulateFailure fails at Automated Testing and skips downstream stages', async () => {
    const res = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        applicationId: createdAppId,
        version: 'v1.0.2-bad',
        environment: 'staging',
        simulateFailure: true,
      });

    expect(res.statusCode).toBe(201);
    await new Promise((r) => setTimeout(r, 250));

    const detail = await request(app)
      .get(`/api/deployments/${res.body.deployment.id}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(detail.statusCode).toBe(200);
    expect(detail.body.deployment.status).toBe('failed');
    const testStage = detail.body.stages.find((s) => s.stage_name === 'Automated Testing');
    const healthStage = detail.body.stages.find((s) => s.stage_name === 'Health Check');
    expect(testStage.status).toBe('failed');
    expect(healthStage.status).toBe('skipped');
  });

  test('6. POST /api/rollbacks safely reverts application to previous successful deployment', async () => {
    const res = await request(app)
      .post('/api/rollbacks')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        applicationId: createdAppId,
        targetDeploymentId: successfulDeploymentId,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.rollback.to_version).toBe('v1.0.1');
  });

  test('7. GET /api/monitoring and GET /api/analytics return telemetry and charts data', async () => {
    const mon = await request(app)
      .get('/api/monitoring')
      .set('Authorization', `Bearer ${authToken}`);
    expect(mon.statusCode).toBe(200);
    expect(Array.isArray(mon.body.services)).toBe(true);
    expect(Array.isArray(mon.body.telemetryHistory)).toBe(true);

    const ana = await request(app)
      .get('/api/analytics')
      .set('Authorization', `Bearer ${authToken}`);
    expect(ana.statusCode).toBe(200);
    expect(ana.body.summary.totalApps).toBeGreaterThanOrEqual(4);
    expect(ana.body.envBreakdown).toBeDefined();
    expect(Array.isArray(ana.body.durationTrend)).toBe(true);
  });
});
