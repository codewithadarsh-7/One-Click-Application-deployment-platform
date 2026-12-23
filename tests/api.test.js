const request = require('supertest');
const app = require('../src/backend/app');
const { initDatabase } = require('../src/backend/config/db');

let authToken;
let createdAppId;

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
        environment: 'staging',
        version: 'v1.0.0',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.application).toBeDefined();
    expect(res.body.application.name).toBe('test-microservice');
    createdAppId = res.body.application.id;
  });

  test('4. POST /api/deployments triggers controlled 6-stage pipeline', async () => {
    const res = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        applicationId: createdAppId,
        version: 'v1.0.1',
        environment: 'staging',
        simulateFailure: false,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.deployment).toBeDefined();
    expect(res.body.stages).toHaveLength(6);

    // Wait briefly for async pipeline stages to complete in test mode
    await new Promise((r) => setTimeout(r, 250));
    const detail = await request(app)
      .get(`/api/deployments/${res.body.deployment.id}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(detail.statusCode).toBe(200);
    expect(detail.body.deployment.status).toBe('success');
  });

  test('5. GET /api/analytics returns accurate summary metrics', async () => {
    const res = await request(app)
      .get('/api/analytics')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.summary).toBeDefined();
    expect(res.body.summary.totalApps).toBeGreaterThanOrEqual(4);
    expect(res.body.summary.totalDeployments).toBeGreaterThanOrEqual(1);
  });
});
