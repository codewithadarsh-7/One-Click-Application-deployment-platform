# LaunchPad – One-Click Application Deployment Platform

**Course:** Foundations of DevOps (24BECSE533) – Modules I, II, III, and IV  
**Stack:** HTML5, CSS3, Bootstrap 5, Chart.js, Node.js, Express.js, PostgreSQL, Jest, Supertest, GitHub Actions, Docker, Docker Compose.

---

## 1. Project Introduction

LaunchPad is a web-based application deployment management platform inspired by modern cloud control planes (Vercel, Railway, Render). It demonstrates a miniature real-world DevOps platform where developers can register applications, trigger controlled 6-stage CI/CD pipelines, inspect live logs, monitor service health, perform safe rollbacks, and analyze deployment metrics.

> **Safety & Scope:** LaunchPad never executes arbitrary user-submitted shell commands or clones untrusted external repositories. All deployment stages run through a controlled backend workflow with predefined stages.

---

## 2. Features

- **Authentication:** JWT-based login & registration with `bcryptjs` password hashing and protected routes.
- **Overview Dashboard:** KPI cards, Build History bar chart, Application Health overview, and Recent Deployment Activity.
- **Application Management:** Full CRUD (Create, Read, Update, Delete) with environment selection (`development`, `staging`, `production`).
- **6-Stage CI/CD Pipeline:** `Source Code` → `Build` → `Automated Testing` → `Artifact Creation` → `Deployment` → `Health Check` with live status polling, timestamps, durations, and a **Simulate Test Failure** toggle.
- **Deployment History:** Searchable and filterable table of all deployments.
- **Monitoring & Health:** Service uptime, health status, simulated CPU/Memory metrics (clearly labeled), recent incidents, and manual/periodic health checks.
- **Logs Management:** Filterable execution logs (`INFO`, `WARN`, `ERROR`, Deployment ID).
- **Safe Rollback:** Revert an application's active version to any previous successful deployment with full audit history.
- **Analytics:** Interactive Chart.js visualizations for application-wise deployments and status distribution.

---

## 3. Demo Credentials

- **Email:** `admin@launchpad.dev`
- **Password:** `Admin@123`

---

## 4. Installation & Local Execution

### Option A: Docker Compose (Recommended)
```bash
docker compose up --build
```
Access the application at `http://localhost:5000`.

### Option B: Local Node.js
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (copy `.env.example` to `.env` and set PostgreSQL credentials, or set `USE_IN_MEMORY_DB=true` for quick local testing without PostgreSQL).
3. Start the server:
   ```bash
   npm start
   ```

---

## 5. Testing

Run the automated Jest + Supertest suite:
```bash
npm test
```

---

## 6. Docker Verification Commands

- `docker images` — Lists built local Docker images (verifies `launchpad-app` and `postgres:16-alpine`).
- `docker ps` — Lists running containers and their health status.
- `docker volume ls` — Verifies the persistent `launchpad_pgdata` volume so PostgreSQL data survives container restarts.
- `docker network ls` — Verifies the user-defined `launchpad-net` bridge network.

### Docker Hub Publishing
Set the following GitHub Repository Secrets in **Settings → Secrets and variables → Actions**:
- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`

---

## 7. API Documentation

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/api/health` | API & Database health check | Public |
| POST | `/api/auth/register` | Register a new user | Public |
| POST | `/api/auth/login` | Authenticate & receive JWT | Public |
| GET | `/api/applications` | List all applications | Bearer |
| POST | `/api/applications` | Register a new application | Bearer |
| PUT | `/api/applications/:id` | Update application | Bearer |
| DELETE | `/api/applications/:id` | Delete application | Bearer |
| GET | `/api/deployments` | List deployments (filterable) | Bearer |
| GET | `/api/deployments/:id` | Get deployment, stages & logs | Bearer |
| POST | `/api/deployments` | Trigger 6-stage pipeline | Bearer |
| GET | `/api/logs` | Query deployment logs | Bearer |
| GET | `/api/monitoring` | Get service metrics & incidents | Bearer |
| POST | `/api/monitoring/check` | Trigger health check | Bearer |
| GET | `/api/rollbacks` | List rollback history | Bearer |
| POST | `/api/rollbacks` | Execute safe rollback | Bearer |
| GET | `/api/analytics` | Get dashboard analytics | Bearer |
