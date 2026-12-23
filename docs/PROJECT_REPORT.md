# LaunchPad – One-Click Application Deployment Platform
## Project Report Material (Foundations of DevOps – 24BECSE533)

### 1. Abstract
Modern software engineering relies on automated, repeatable, and observable deployment pipelines. **LaunchPad** is a full-stack DevOps control plane designed to demonstrate core DevOps principles—Version Control (Module I), Continuous Integration & Testing (Module II/III), and Containerization (Module IV)—in a unified, developer-friendly web interface.

### 2. Introduction & Problem Statement
Manual deployments are error-prone, lack auditability, and make rollbacks risky. Developers need a centralized platform to register services, trigger standardized pipelines, inspect logs, monitor health, and roll back safely when regressions occur.

### 3. Proposed System & Architecture
LaunchPad follows a 3-tier architecture:
1. **Presentation Layer:** Responsive dark-theme SaaS UI built with HTML5, CSS3, Bootstrap 5, and Chart.js.
2. **Application Layer:** Node.js + Express.js REST API with JWT authentication, modular controllers, and an asynchronous 6-stage pipeline engine.
3. **Data Layer:** PostgreSQL relational database with 7 normalized tables (`users`, `applications`, `deployments`, `pipeline_stages`, `deployment_logs`, `application_metrics`, `rollback_history`).

```
[Browser UI (Bootstrap 5 + Chart.js)]
                 │  REST API (JSON + JWT)
                 ▼
[Express.js Backend (Node.js 20)]
                 │  SQL (pg Pool)
                 ▼
[PostgreSQL 16 (Persistent Volume)]
```

### 4. DevOps Lifecycle & Git Workflow (Module I)
- Structured repository with `main` branch and feature branches (`feature/pipeline-ui`, `feature/monitoring-dashboard`).
- Meaningful, atomic commits.
- Merge-conflict resolution demonstrated locally by modifying shared configuration/documentation across branches and resolving conflicts cleanly before merging.

### 5. CI/CD Pipeline (Module III)
Configured in `.github/workflows/ci.yml`:
1. Triggers on `push` and `pull_request` to `main`/`master`.
2. Checks out code and sets up Node.js 20.
3. Installs dependencies (`npm ci`) and runs Jest + Supertest (`npm test`).
4. Builds the Docker image and pushes to Docker Hub when `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` secrets are configured.

### 6. Docker Implementation (Module IV)
- **Dockerfile:** Multi-step lightweight `node:20-alpine` image running as a non-root `appuser` with `HEALTHCHECK`.
- **Docker Compose:** Orchestrates `db` (`postgres:16-alpine`) and `app` on a user-defined bridge network (`launchpad-net`) with a named volume (`launchpad_pgdata`) for persistent storage.

### 7. Conclusion
LaunchPad successfully integrates full-stack web development with industry-standard DevOps practices, providing a safe, observable, and containerized deployment platform.
