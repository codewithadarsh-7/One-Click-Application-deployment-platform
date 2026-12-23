/* global api, bootstrap, Chart */

let pipelinePollTimer = null;
let monitorPollTimer = null;
let chartInstances = [];
const notifications = [];

function addNotification(title, message, type = 'info') {
  notifications.unshift({
    id: Date.now(),
    title,
    message,
    type,
    time: new Date().toLocaleTimeString(),
  });
  if (notifications.length > 15) notifications.pop();
  renderNotifications();
}

function renderNotifications() {
  const dot = document.getElementById('notifDot');
  const list = document.getElementById('notifList');
  if (!dot || !list) return;

  if (notifications.length === 0) {
    dot.classList.add('d-none');
    list.innerHTML = `<div class="text-secondary py-2 text-center">No new notifications.</div>`;
    return;
  }

  dot.classList.remove('d-none');
  list.innerHTML = notifications
    .map(
      (n) => `
    <div class="p-2 rounded mb-1" style="background: var(--bg-elevated); border: 1px solid var(--border-subtle);">
      <div class="d-flex justify-content-between">
        <span class="fw-semibold ${n.type === 'error' ? 'text-danger' : n.type === 'success' ? 'text-success' : 'text-primary'}">${n.title}</span>
        <span class="text-muted" style="font-size: 0.7rem;">${n.time}</span>
      </div>
      <div class="text-secondary mt-1" style="font-size: 0.78rem;">${n.message}</div>
    </div>
  `
    )
    .join('');
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const bg = type === 'error' ? 'text-bg-danger' : type === 'warn' ? 'text-bg-warning' : 'text-bg-success';
  const el = document.createElement('div');
  el.className = `toast align-items-center ${bg} border-0 shadow`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body fw-medium">${message}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>
  `;
  container.appendChild(el);
  const toast = new bootstrap.Toast(el, { delay: 3500 });
  toast.show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}

function statusBadge(status) {
  const s = (status || 'pending').toLowerCase();
  const icon =
    s === 'success' || s === 'healthy'
      ? 'bi-check-circle-fill'
      : s === 'failed' || s === 'degraded'
      ? 'bi-x-circle-fill'
      : s === 'running'
      ? 'bi-arrow-repeat'
      : s === 'skipped'
      ? 'bi-slash-circle'
      : 'bi-clock';
  return `<span class="status-badge status-${s}"><i class="bi ${icon}"></i> ${s}</span>`;
}

function envPill(env) {
  const e = (env || 'development').toLowerCase();
  return `<span class="env-pill env-${e}">${e}</span>`;
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

function clearTimersAndCharts() {
  if (pipelinePollTimer) {
    clearInterval(pipelinePollTimer);
    pipelinePollTimer = null;
  }
  if (monitorPollTimer) {
    clearInterval(monitorPollTimer);
    monitorPollTimer = null;
  }
  chartInstances.forEach((c) => c.destroy());
  chartInstances = [];
}

function confirmAction(title, message, onConfirm) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;
  const modalEl = document.getElementById('confirmModal');
  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  const okBtn = document.getElementById('confirmOkBtn');
  const newBtn = okBtn.cloneNode(true);
  okBtn.parentNode.replaceChild(newBtn, okBtn);
  newBtn.addEventListener('click', async () => {
    modal.hide();
    await onConfirm();
  });
  modal.show();
}

async function openDeploymentDetail(deploymentId) {
  const modalEl = document.getElementById('deployDetailModal');
  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  document.getElementById('deployDetailTitle').textContent = `Deployment #${deploymentId}`;
  document.getElementById('deployDetailBody').innerHTML = `<div class="text-center py-4 text-secondary">Loading pipeline details...</div>`;
  modal.show();

  try {
    const data = await api.get(`/deployments/${deploymentId}`);
    const { deployment: d, stages, logs } = data;
    document.getElementById('deployDetailTitle').innerHTML = `Deployment #${d.id} · ${d.application_name} ${statusBadge(d.status)}`;
    document.getElementById('deployDetailBody').innerHTML = `
      <div class="row g-2 mb-3 small">
        <div class="col-sm-3"><span class="text-secondary">Version:</span> <code class="ms-1">${d.version}</code></div>
        <div class="col-sm-3"><span class="text-secondary">Env:</span> <span class="ms-1">${envPill(d.environment)}</span></div>
        <div class="col-sm-3"><span class="text-secondary">Duration:</span> <strong class="ms-1">${d.duration_ms || 0} ms</strong></div>
        <div class="col-sm-3"><span class="text-secondary">By:</span> <strong class="ms-1">${d.triggered_by}</strong></div>
      </div>
      <h6 class="small text-uppercase text-secondary fw-semibold mb-2">Stage Breakdown</h6>
      <div class="row g-2 mb-3">
        ${stages
          .map(
            (s) => `
          <div class="col-md-4">
            <div class="stage-card stage-${s.status} p-2">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="small fw-semibold">${s.stage_order}. ${s.stage_name}</span>
                ${statusBadge(s.status)}
              </div>
              <div class="small text-secondary">${s.duration_ms ? `${s.duration_ms} ms` : '—'}</div>
              ${s.error_message ? `<div class="small text-danger mt-1">${s.error_message}</div>` : ''}
            </div>
          </div>
        `
          )
          .join('')}
      </div>
      <h6 class="small text-uppercase text-secondary fw-semibold mb-2">Execution Logs</h6>
      <div class="log-console" style="max-height: 220px;">
        ${
          logs.length === 0
            ? `<div class="text-secondary">No logs recorded.</div>`
            : logs
                .map(
                  (l) => `<div class="log-line log-${l.level}">[${new Date(l.created_at).toLocaleTimeString()}] [${l.level}] ${l.message}</div>`
                )
                .join('')
        }
      </div>
    `;
  } catch (err) {
    document.getElementById('deployDetailBody').innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

async function checkTopbarHealth() {
  const pill = document.getElementById('liveHealthPill');
  if (!pill) return;
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    if (res.ok && data.status === 'ok') {
      pill.className = 'badge bg-success-subtle text-success border border-success-subtle py-2 px-2';
      pill.innerHTML = `<i class="bi bi-circle-fill me-1" style="font-size: 0.45rem;"></i> API &amp; DB Healthy`;
    } else {
      throw new Error('Degraded');
    }
  } catch (_err) {
    pill.className = 'badge bg-danger-subtle text-danger border border-danger-subtle py-2 px-2';
    pill.innerHTML = `<i class="bi bi-exclamation-triangle-fill me-1"></i> API Degraded`;
  }
}

// Auth Setup
function initAuth() {
  const tabLoginBtn = document.getElementById('tabLoginBtn');
  const tabRegisterBtn = document.getElementById('tabRegisterBtn');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  tabLoginBtn.addEventListener('click', () => {
    tabLoginBtn.classList.add('active');
    tabRegisterBtn.classList.remove('active');
    loginForm.classList.remove('d-none');
    registerForm.classList.add('d-none');
  });

  tabRegisterBtn.addEventListener('click', () => {
    tabRegisterBtn.classList.add('active');
    tabLoginBtn.classList.remove('active');
    registerForm.classList.remove('d-none');
    loginForm.classList.add('d-none');
  });

  document.getElementById('fillDemoBtn').addEventListener('click', () => {
    document.getElementById('loginEmail').value = 'admin@launchpad.dev';
    document.getElementById('loginPassword').value = 'Admin@123';
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const email = document.getElementById('loginEmail').value;
      const password = document.getElementById('loginPassword').value;
      const data = await api.post('/auth/login', { email, password });
      api.setToken(data.token);
      api.setUser(data.user);
      showAppShell();
      showToast('Welcome back to LaunchPad!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const username = document.getElementById('regUsername').value;
      const email = document.getElementById('regEmail').value;
      const password = document.getElementById('regPassword').value;
      const data = await api.post('/auth/register', { username, email, password });
      api.setToken(data.token);
      api.setUser(data.user);
      showAppShell();
      showToast('Account created successfully!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    api.clearToken();
    window.location.reload();
  });
}

function showAppShell() {
  document.getElementById('authView').classList.add('d-none');
  document.getElementById('appShell').classList.remove('d-none');
  const user = api.getUser();
  if (user) {
    document.getElementById('userNameText').textContent = user.username;
    document.getElementById('userRoleText').textContent = user.role;
    document.getElementById('userAvatar').textContent = (user.username || 'A')[0].toUpperCase();
  }
  checkTopbarHealth();
  setInterval(checkTopbarHealth, 15000);
  navigateTo('overview');
}

function navigateTo(page, preselectAppId = null) {
  clearTimersAndCharts();

  document.querySelectorAll('.nav-item-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });

  const titles = {
    overview: 'Control Plane Overview',
    applications: 'Applications Registry',
    pipeline: 'CI/CD Pipeline Runner',
    environments: 'Environment Matrix & Promotion',
    monitoring: 'Health & Telemetry Monitoring',
    logs: 'Logs Explorer',
    rollback: 'Rollback Center',
    analytics: 'Deployment Analytics',
    history: 'Deployment History',
    architecture: 'DevOps Blueprint & Stack',
  };
  document.getElementById('pageTitle').textContent = titles[page] || 'Overview';
  document.getElementById('sidebar').classList.remove('open');

  const body = document.getElementById('pageBody');
  body.innerHTML = `<div class="text-center py-5 text-secondary"><div class="spinner-border spinner-border-sm me-2"></div>Loading view...</div>`;

  if (page === 'overview') renderOverview();
  else if (page === 'applications') renderApplications();
  else if (page === 'pipeline') renderPipeline(preselectAppId);
  else if (page === 'environments') renderEnvironments();
  else if (page === 'history') renderHistory();
  else if (page === 'monitoring') renderMonitoring();
  else if (page === 'logs') renderLogs();
  else if (page === 'rollback') renderRollback();
  else if (page === 'analytics') renderAnalytics();
  else if (page === 'architecture') renderArchitecture();
}

// 1. Overview
async function renderOverview() {
  try {
    const [analytics, appsData] = await Promise.all([api.get('/analytics'), api.get('/applications')]);
    const s = analytics.summary;
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="row g-3 mb-4">
        <div class="col-sm-6 col-xl-3">
          <div class="lp-card kpi-card">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <div class="text-secondary small fw-medium">Total Applications</div>
              <div class="kpi-icon-box bg-primary-subtle text-primary"><i class="bi bi-box-seam"></i></div>
            </div>
            <div class="kpi-value">${s.totalApps}</div>
            <div class="small text-success mt-2"><i class="bi bi-check2-circle me-1"></i>${s.runningServices} healthy services</div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="lp-card kpi-card">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <div class="text-secondary small fw-medium">Successful Deploys</div>
              <div class="kpi-icon-box bg-success-subtle text-success"><i class="bi bi-rocket-takeoff"></i></div>
            </div>
            <div class="kpi-value text-success">${s.successfulDeployments}</div>
            <div class="small text-secondary mt-2">Out of ${s.totalDeployments} total runs</div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="lp-card kpi-card">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <div class="text-secondary small fw-medium">Failed Deployments</div>
              <div class="kpi-icon-box bg-danger-subtle text-danger"><i class="bi bi-exclamation-octagon"></i></div>
            </div>
            <div class="kpi-value text-danger">${s.failedDeployments}</div>
            <div class="small text-secondary mt-2">Avg duration: ${s.avgDurationMs} ms</div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="lp-card kpi-card">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <div class="text-secondary small fw-medium">Success Rate</div>
              <div class="kpi-icon-box bg-info-subtle text-info"><i class="bi bi-graph-up-arrow"></i></div>
            </div>
            <div class="kpi-value text-info">${s.successRate}%</div>
            <div class="small text-secondary mt-2">Across all environments</div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-7">
          <div class="lp-card h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-semibold mb-0">Build &amp; Deployment History</h6>
              <span class="small text-secondary">Live PostgreSQL metrics</span>
            </div>
            <canvas id="overviewChart" height="145"></canvas>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="lp-card h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-semibold mb-0">Service Health Matrix</h6>
              <button class="btn btn-link btn-sm text-primary p-0 text-decoration-none" id="ovViewAllApps">Manage &rarr;</button>
            </div>
            <div class="d-flex flex-column gap-2">
              ${appsData.applications
                .slice(0, 5)
                .map(
                  (app) => `
                <div class="d-flex align-items-center justify-content-between p-2 rounded-3" style="background: var(--bg-elevated); border: 1px solid var(--border-subtle);">
                  <div>
                    <div class="fw-semibold d-flex align-items-center gap-2">
                      ${app.name} <code class="small text-info">${app.version}</code>
                    </div>
                    <div class="mt-1">${envPill(app.environment)}</div>
                  </div>
                  ${statusBadge(app.status)}
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="lp-card">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h6 class="fw-semibold mb-0">Recent Deployment Activity</h6>
          <span class="small text-secondary">Click any row to inspect pipeline &amp; logs</span>
        </div>
        <div class="table-responsive">
          <table class="table table-dark-custom align-middle">
            <thead>
              <tr><th>ID</th><th>Application</th><th>Version</th><th>Environment</th><th>Duration</th><th>Status</th><th>Started</th></tr>
            </thead>
            <tbody>
              ${analytics.recentActivity
                .map(
                  (d) => `
                <tr class="clickable-row ov-dep-row" data-id="${d.id}">
                  <td class="mono text-secondary">#${d.id}</td>
                  <td class="fw-semibold">${d.application_name}</td>
                  <td><code>${d.version}</code></td>
                  <td>${envPill(d.environment)}</td>
                  <td class="small text-secondary">${d.duration_ms ? `${d.duration_ms} ms` : '—'}</td>
                  <td>${statusBadge(d.status)}</td>
                  <td class="small text-secondary">${formatDate(d.started_at)}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('ovViewAllApps').addEventListener('click', () => navigateTo('applications'));
    document.querySelectorAll('.ov-dep-row').forEach((row) => {
      row.addEventListener('click', () => openDeploymentDetail(Number(row.dataset.id)));
    });

    const ctx = document.getElementById('overviewChart').getContext('2d');
    chartInstances.push(
      new Chart(ctx, {
        type: 'bar',
        data: {
          labels: analytics.appWise.map((a) => a.name),
          datasets: [
            { label: 'Success', data: analytics.appWise.map((a) => a.success), backgroundColor: '#10b981', borderRadius: 5 },
            { label: 'Failed', data: analytics.appWise.map((a) => a.failed), backgroundColor: '#ef4444', borderRadius: 5 },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { labels: { color: '#a1a1aa' } } },
          scales: {
            x: { ticks: { color: '#a1a1aa' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#a1a1aa', stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.05)' } },
          },
        },
      })
    );
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 2. Applications
async function renderApplications() {
  try {
    const data = await api.get('/applications');
    const apps = data.applications;
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="text-secondary small">Register services, manage target environments, and launch one-click deployments.</div>
        <button class="btn btn-primary btn-sm fw-semibold" id="addAppBtn"><i class="bi bi-plus-lg me-1"></i> Register Application</button>
      </div>
      <div class="lp-card">
        ${
          apps.length === 0
            ? `<div class="text-center py-5 text-secondary">No applications registered yet. Click "Register Application" to begin.</div>`
            : `<div class="table-responsive">
                <table class="table table-dark-custom align-middle">
                  <thead>
                    <tr><th>Application</th><th>Environment</th><th>Version</th><th>Status</th><th>Last Deployed</th><th class="text-end">Actions</th></tr>
                  </thead>
                  <tbody>
                    ${apps
                      .map(
                        (a) => `
                      <tr>
                        <td>
                          <div class="fw-semibold">${a.name}</div>
                          <div class="small text-secondary">${a.description || 'No description provided'}</div>
                        </td>
                        <td>${envPill(a.environment)}</td>
                        <td><code>${a.version}</code></td>
                        <td>${statusBadge(a.status)}</td>
                        <td class="small text-secondary">${formatDate(a.last_deployed_at)}</td>
                        <td class="text-end text-nowrap">
                          <button class="btn btn-sm btn-primary me-1 deploy-app-btn" data-id="${a.id}"><i class="bi bi-rocket-takeoff me-1"></i>Deploy</button>
                          <button class="btn btn-sm btn-outline-secondary me-1 edit-app-btn" data-id="${a.id}" title="Edit"><i class="bi bi-pencil"></i></button>
                          <button class="btn btn-sm btn-outline-danger delete-app-btn" data-id="${a.id}" data-name="${a.name}" title="Delete"><i class="bi bi-trash"></i></button>
                        </td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    `;

    document.getElementById('addAppBtn').addEventListener('click', () => openAppModal());
    document.querySelectorAll('.edit-app-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const app = apps.find((x) => x.id === Number(btn.dataset.id));
        openAppModal(app);
      });
    });
    document.querySelectorAll('.delete-app-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        confirmAction('Delete Application', `Delete "${btn.dataset.name}" and all its deployment history?`, async () => {
          await api.delete(`/applications/${btn.dataset.id}`);
          showToast('Application deleted');
          renderApplications();
        });
      });
    });
    document.querySelectorAll('.deploy-app-btn').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo('pipeline', Number(btn.dataset.id)));
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAppModal(app = null) {
  document.getElementById('appModalTitle').textContent = app ? 'Edit Application' : 'Register Application';
  document.getElementById('appId').value = app ? app.id : '';
  document.getElementById('appName').value = app ? app.name : '';
  document.getElementById('appDesc').value = app ? app.description || '' : '';
  document.getElementById('appEnv').value = app ? app.environment : 'development';
  document.getElementById('appVersion').value = app ? app.version : 'v1.0.0';
  bootstrap.Modal.getOrCreateInstance(document.getElementById('appModal')).show();
}

// 3. CI/CD Pipeline
async function renderPipeline(preselectAppId = null, autoWatchDeploymentId = null) {
  try {
    const appsData = await api.get('/applications');
    const apps = appsData.applications;
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="lp-card mb-4">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h6 class="fw-semibold mb-0"><i class="bi bi-sliders2 me-2 text-primary"></i>Trigger Controlled CI/CD Deployment</h6>
          <span class="small text-secondary">Safe simulated workflow · 6 Stages</span>
        </div>
        <form id="triggerDeployForm" class="row g-3 align-items-end">
          <div class="col-md-3">
            <label class="form-label small text-secondary">Application</label>
            <select class="form-select" id="pipeAppSelect" required>
              ${apps
                .map(
                  (a) =>
                    `<option value="${a.id}" ${preselectAppId === a.id ? 'selected' : ''}>${a.name} (${a.version})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="col-md-2">
            <label class="form-label small text-secondary">Release Tag</label>
            <input type="text" class="form-control mono" id="pipeVersion" value="v2.5.0" required />
          </div>
          <div class="col-md-2">
            <label class="form-label small text-secondary">Target Environment</label>
            <select class="form-select" id="pipeEnv">
              <option value="development">Development</option>
              <option value="staging">Staging</option>
              <option value="production">Production</option>
            </select>
          </div>
          <div class="col-md-3">
            <div class="form-check form-switch mb-2">
              <input class="form-check-input" type="checkbox" id="simulateFailureToggle" />
              <label class="form-check-label small text-warning fw-medium" for="simulateFailureToggle">
                Simulate Test Failure (Demo)
              </label>
            </div>
          </div>
          <div class="col-md-2">
            <button type="submit" class="btn btn-primary w-100 fw-semibold">
              <i class="bi bi-play-fill me-1"></i> Deploy Now
            </button>
          </div>
        </form>
      </div>

      <div class="lp-card mb-4">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h6 class="fw-semibold mb-0">6-Stage Pipeline Visualization</h6>
          <span id="pipelineOverallBadge" class="small text-secondary">Ready to execute</span>
        </div>
        <div class="progress mb-3" style="height: 6px; background: var(--bg-elevated);">
          <div id="pipelineProgressBar" class="progress-bar bg-primary" style="width: 0%; transition: width 0.35s ease;"></div>
        </div>
        <div class="pipeline-flow" id="pipelineStagesGrid">
          ${[
            ['Source Code', 'bi-git'],
            ['Build', 'bi-hammer'],
            ['Automated Testing', 'bi-shield-check'],
            ['Artifact Creation', 'bi-box-seam'],
            ['Deployment', 'bi-cloud-upload'],
            ['Health Check', 'bi-heart-pulse'],
          ]
            .map(
              ([name, icon], idx) => `
            <div class="stage-card">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="small text-secondary">Stage ${idx + 1}</span>
                <i class="bi ${icon} text-secondary"></i>
              </div>
              <div class="fw-semibold mb-2" style="font-size: 0.86rem;">${name}</div>
              ${statusBadge('pending')}
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="lp-card">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h6 class="fw-semibold mb-0"><i class="bi bi-terminal me-2 text-info"></i>Live Pipeline Console</h6>
          <button class="btn btn-outline-secondary btn-sm" id="copyPipeLogsBtn"><i class="bi bi-clipboard me-1"></i>Copy Logs</button>
        </div>
        <div class="log-console" id="pipelineLogsConsole">
          <div class="text-secondary">Awaiting deployment trigger...</div>
        </div>
      </div>
    `;

    document.getElementById('copyPipeLogsBtn').addEventListener('click', () => {
      const text = document.getElementById('pipelineLogsConsole').innerText;
      navigator.clipboard.writeText(text).then(() => showToast('Pipeline logs copied to clipboard'));
    });

    document.getElementById('triggerDeployForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.post('/deployments', {
          applicationId: Number(document.getElementById('pipeAppSelect').value),
          version: document.getElementById('pipeVersion').value,
          environment: document.getElementById('pipeEnv').value,
          simulateFailure: document.getElementById('simulateFailureToggle').checked,
        });
        const depId = res.deployment.id;
        showToast(`Deployment #${depId} started!`);
        addNotification(`Deployment #${depId}`, `Pipeline initiated for ${res.deployment.version} (${res.deployment.environment}).`, 'info');
        pollDeployment(depId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    if (autoWatchDeploymentId) {
      pollDeployment(autoWatchDeploymentId);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function pollDeployment(deploymentId) {
  if (pipelinePollTimer) clearInterval(pipelinePollTimer);

  const stageIcons = {
    'Source Code': 'bi-git',
    Build: 'bi-hammer',
    'Automated Testing': 'bi-shield-check',
    'Artifact Creation': 'bi-box-seam',
    Deployment: 'bi-cloud-upload',
    'Health Check': 'bi-heart-pulse',
  };

  const fetchAndRender = async () => {
    try {
      const data = await api.get(`/deployments/${deploymentId}`);
      const { deployment, stages, logs } = data;

      const badgeEl = document.getElementById('pipelineOverallBadge');
      if (badgeEl) {
        badgeEl.innerHTML = `<span class="mono me-2">Deployment #${deployment.id}</span> ${statusBadge(deployment.status)}`;
      }

      const doneCount = stages.filter((s) => s.status === 'success' || s.status === 'failed' || s.status === 'skipped').length;
      const pct = Math.round((doneCount / stages.length) * 100);
      const bar = document.getElementById('pipelineProgressBar');
      if (bar) {
        bar.style.width = `${pct}%`;
        bar.className = `progress-bar ${deployment.status === 'failed' ? 'bg-danger' : deployment.status === 'success' ? 'bg-success' : 'bg-primary'}`;
      }

      const grid = document.getElementById('pipelineStagesGrid');
      if (grid) {
        grid.innerHTML = stages
          .map(
            (s) => `
          <div class="stage-card stage-${s.status}">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <span class="small text-secondary">Stage ${s.stage_order}</span>
              <i class="bi ${stageIcons[s.stage_name] || 'bi-gear'} text-secondary"></i>
            </div>
            <div class="fw-semibold mb-2" style="font-size: 0.86rem;">${s.stage_name}</div>
            ${statusBadge(s.status)}
            <div class="small text-secondary mono mt-2">${s.duration_ms ? `${s.duration_ms} ms` : '—'}</div>
            ${s.error_message ? `<div class="small text-danger mt-2" style="font-size: 0.75rem;">${s.error_message}</div>` : ''}
          </div>
        `
          )
          .join('');
      }

      const consoleEl = document.getElementById('pipelineLogsConsole');
      if (consoleEl) {
        consoleEl.innerHTML = logs
          .map(
            (l) => `<div class="log-line log-${l.level}">[${new Date(l.created_at).toLocaleTimeString()}] [${l.level}] ${l.message}</div>`
          )
          .join('');
        consoleEl.scrollTop = consoleEl.scrollHeight;
      }

      if (deployment.status === 'success' || deployment.status === 'failed') {
        clearInterval(pipelinePollTimer);
        pipelinePollTimer = null;
        const ok = deployment.status === 'success';
        showToast(
          ok ? `Deployment #${deployment.id} succeeded!` : `Deployment #${deployment.id} failed at Automated Testing!`,
          ok ? 'success' : 'error'
        );
        addNotification(
          ok ? `Deployment #${deployment.id} Succeeded` : `Deployment #${deployment.id} Failed`,
          `${deployment.application_name} (${deployment.version}) finished with status: ${deployment.status}.`,
          ok ? 'success' : 'error'
        );
      }
    } catch (_err) {
      clearInterval(pipelinePollTimer);
    }
  };

  await fetchAndRender();
  pipelinePollTimer = setInterval(fetchAndRender, 500);
}

// 4. Environments & Promotion Matrix
async function renderEnvironments() {
  try {
    const data = await api.get('/applications');
    const apps = data.applications;
    const envs = [
      { key: 'development', label: 'Development', desc: 'Rapid iteration & feature verification' },
      { key: 'staging', label: 'Staging', desc: 'Pre-production QA & integration testing' },
      { key: 'production', label: 'Production', desc: 'Live customer-facing workloads' },
    ];

    const body = document.getElementById('pageBody');
    body.innerHTML = `
      <div class="text-secondary small mb-3">
        Compare active releases across environments and promote applications through the release lifecycle (Development &rarr; Staging &rarr; Production).
      </div>
      <div class="row g-3">
        ${envs
          .map((env) => {
            const envApps = apps.filter((a) => a.environment === env.key);
            const nextEnv = env.key === 'development' ? 'staging' : env.key === 'staging' ? 'production' : null;
            return `
            <div class="col-lg-4">
              <div class="lp-card h-100">
                <div class="d-flex justify-content-between align-items-center mb-1">
                  ${envPill(env.key)}
                  <span class="badge bg-secondary-subtle text-secondary">${envApps.length} services</span>
                </div>
                <div class="small text-secondary mb-3">${env.desc}</div>
                <div class="d-flex flex-column gap-2">
                  ${
                    envApps.length === 0
                      ? `<div class="text-center py-4 text-secondary small border border-secondary-subtle rounded-3">No services in ${env.label}</div>`
                      : envApps
                          .map(
                            (a) => `
                        <div class="p-3 rounded-3" style="background: var(--bg-elevated); border: 1px solid var(--border-subtle);">
                          <div class="d-flex justify-content-between align-items-center mb-1">
                            <span class="fw-semibold">${a.name}</span>
                            ${statusBadge(a.status)}
                          </div>
                          <div class="small text-secondary mb-2">Active Version: <code class="text-info">${a.version}</code></div>
                          ${
                            nextEnv
                              ? `<button class="btn btn-outline-primary btn-sm w-100 promote-btn" data-id="${a.id}" data-target="${nextEnv}">
                                  <i class="bi bi-arrow-up-right-circle me-1"></i>Promote to ${nextEnv}
                                 </button>`
                              : `<span class="small text-success"><i class="bi bi-shield-check me-1"></i>Production Release</span>`
                          }
                        </div>
                      `
                          )
                          .join('')
                  }
                </div>
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    `;

    document.querySelectorAll('.promote-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        const target = btn.dataset.target;
        confirmAction('Promote Application', `Trigger deployment pipeline to promote this service to ${target}?`, async () => {
          const res = await api.post(`/applications/${id}/promote`, { targetEnvironment: target });
          showToast(res.message);
          navigateTo('pipeline', id);
          setTimeout(() => pollDeployment(res.deployment.id), 100);
        });
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 5. Monitoring & Telemetry
async function renderMonitoring() {
  const loadMonitorView = async () => {
    try {
      const data = await api.get('/monitoring');
      const body = document.getElementById('pageBody');

      body.innerHTML = `
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="small text-secondary"><i class="bi bi-info-circle me-1 text-info"></i>${data.note}</div>
          <div class="d-flex align-items-center gap-2">
            <div class="form-check form-switch mb-0 me-2">
              <input class="form-check-input" type="checkbox" id="monitorAutoToggle" ${monitorPollTimer ? 'checked' : ''} />
              <label class="form-check-label small text-secondary" for="monitorAutoToggle">Auto-Refresh (5s)</label>
            </div>
            <button class="btn btn-primary btn-sm" id="runHealthBtn"><i class="bi bi-heart-pulse me-1"></i> Run Health Check</button>
          </div>
        </div>

        <div class="row g-3 mb-4">
          ${data.services
            .map(
              (s) => `
            <div class="col-md-4">
              <div class="lp-card h-100">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <div class="fw-semibold">${s.application_name}</div>
                  ${statusBadge(s.health_status)}
                </div>
                <div class="mb-3 d-flex align-items-center gap-2">${envPill(s.environment)} <code class="small">${s.version}</code></div>
                <div class="mb-2">
                  <div class="d-flex justify-content-between small mb-1"><span>CPU Usage (Simulated)</span><span class="mono">${s.cpu_usage}%</span></div>
                  <div class="progress" style="height: 6px;"><div class="progress-bar ${s.cpu_usage > 75 ? 'bg-danger' : 'bg-primary'}" style="width: ${s.cpu_usage}%"></div></div>
                </div>
                <div class="mb-3">
                  <div class="d-flex justify-content-between small mb-1"><span>Memory Usage (Simulated)</span><span class="mono">${s.memory_usage}%</span></div>
                  <div class="progress" style="height: 6px;"><div class="progress-bar ${s.memory_usage > 80 ? 'bg-danger' : 'bg-info'}" style="width: ${s.memory_usage}%"></div></div>
                </div>
                <div class="d-flex justify-content-between align-items-center pt-2 border-top border-secondary-subtle">
                  <span class="small text-secondary">Uptime: <strong class="text-success">${s.uptime_percent}%</strong></span>
                  ${
                    s.health_status === 'degraded'
                      ? `<button class="btn btn-outline-success btn-sm toggle-svc-btn" data-id="${s.application_id}" data-action="recover">Restart / Recover</button>`
                      : `<button class="btn btn-outline-warning btn-sm toggle-svc-btn" data-id="${s.application_id}" data-action="degrade">Simulate Incident</button>`
                  }
                </div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="row g-3">
          <div class="col-lg-7">
            <div class="lp-card h-100">
              <h6 class="fw-semibold mb-3">CPU &amp; Memory Telemetry Trend (Simulated)</h6>
              <canvas id="telemetryChart" height="150"></canvas>
            </div>
          </div>
          <div class="col-lg-5">
            <div class="lp-card h-100">
              <h6 class="fw-semibold mb-3">Recent Incidents</h6>
              ${
                data.incidents.length === 0
                  ? `<div class="text-secondary small py-4 text-center">All clear! No recent deployment incidents.</div>`
                  : `<div class="d-flex flex-column gap-2">
                      ${data.incidents
                        .slice(0, 5)
                        .map(
                          (i) => `<div class="p-2 rounded-3 d-flex justify-content-between align-items-center clickable-row mon-inc-row" data-id="${i.deployment_id}" style="background: var(--bg-elevated);">
                            <div>
                              <div class="small fw-semibold text-danger">#${i.deployment_id} · ${i.application_name}</div>
                              <div class="text-secondary" style="font-size: 0.74rem;">${i.version} · ${i.environment}</div>
                            </div>
                            <span class="small text-secondary">${new Date(i.started_at).toLocaleTimeString()}</span>
                          </div>`
                        )
                        .join('')}
                    </div>`
              }
            </div>
          </div>
        </div>
      `;

      document.getElementById('runHealthBtn').addEventListener('click', async () => {
        await api.post('/monitoring/check', {});
        showToast('Health check executed across all services');
        loadMonitorView();
      });

      document.querySelectorAll('.toggle-svc-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const res = await api.post(`/monitoring/service/${btn.dataset.id}`, { action: btn.dataset.action });
          showToast(res.message, btn.dataset.action === 'degrade' ? 'warn' : 'success');
          loadMonitorView();
        });
      });

      document.querySelectorAll('.mon-inc-row').forEach((row) => {
        row.addEventListener('click', () => openDeploymentDetail(Number(row.dataset.id)));
      });

      document.getElementById('monitorAutoToggle').addEventListener('change', (e) => {
        if (e.target.checked) {
          monitorPollTimer = setInterval(async () => {
            await api.post('/monitoring/check', {});
            loadMonitorView();
          }, 5000);
          showToast('Auto-monitoring enabled (every 5s)');
        } else if (monitorPollTimer) {
          clearInterval(monitorPollTimer);
          monitorPollTimer = null;
        }
      });

      chartInstances.forEach((c) => c.destroy());
      chartInstances = [];
      const hist = data.telemetryHistory || [];
      chartInstances.push(
        new Chart(document.getElementById('telemetryChart').getContext('2d'), {
          type: 'line',
          data: {
            labels: hist.map((h) => `${h.application_name} (${new Date(h.recorded_at).toLocaleTimeString()})`),
            datasets: [
              { label: 'CPU %', data: hist.map((h) => Number(h.cpu_usage)), borderColor: '#3b82f6', tension: 0.35, fill: false },
              { label: 'Memory %', data: hist.map((h) => Number(h.memory_usage)), borderColor: '#06b6d4', tension: 0.35, fill: false },
            ],
          },
          options: {
            responsive: true,
            plugins: { legend: { labels: { color: '#a1a1aa' } } },
            scales: {
              x: { ticks: { display: false }, grid: { color: 'rgba(255,255,255,0.04)' } },
              y: { min: 0, max: 100, ticks: { color: '#a1a1aa' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            },
          },
        })
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  await loadMonitorView();
}

// 6. Logs Explorer
async function renderLogs() {
  const body = document.getElementById('pageBody');
  body.innerHTML = `
    <div class="lp-card mb-3">
      <div class="row g-2 align-items-center">
        <div class="col-md-4">
          <select id="logLevelFilter" class="form-select form-select-sm">
            <option value="">All Severity Levels</option>
            <option value="INFO">INFO</option>
            <option value="WARN">WARN</option>
            <option value="ERROR">ERROR</option>
          </select>
        </div>
        <div class="col-md-4">
          <input type="number" id="logDepFilter" class="form-control form-control-sm" placeholder="Filter by Deployment ID (e.g. 1)" />
        </div>
        <div class="col-md-2">
          <button id="logFilterBtn" class="btn btn-primary btn-sm w-100">Apply Filters</button>
        </div>
        <div class="col-md-2">
          <button id="copyAllLogsBtn" class="btn btn-outline-secondary btn-sm w-100"><i class="bi bi-clipboard me-1"></i>Copy</button>
        </div>
      </div>
    </div>
    <div class="lp-card">
      <div class="log-console" id="logsViewerConsole"></div>
    </div>
  `;

  const loadLogs = async () => {
    const q = new URLSearchParams();
    const lvl = document.getElementById('logLevelFilter').value;
    const depId = document.getElementById('logDepFilter').value;
    if (lvl) q.set('level', lvl);
    if (depId) q.set('deployment_id', depId);

    const data = await api.get(`/logs?${q.toString()}`);
    const consoleEl = document.getElementById('logsViewerConsole');
    consoleEl.innerHTML =
      data.logs.length === 0
        ? `<div class="text-secondary">No logs match the selected filter.</div>`
        : data.logs
            .map(
              (l) => `<div class="log-line log-${l.level}">[${formatDate(l.created_at)}] [Dep #${l.deployment_id}] [${l.level}] ${l.message}</div>`
            )
            .join('');
  };

  document.getElementById('logFilterBtn').addEventListener('click', loadLogs);
  document.getElementById('copyAllLogsBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('logsViewerConsole').innerText).then(() => showToast('Logs copied'));
  });
  await loadLogs();
}

// 7. Deployment History
async function renderHistory() {
  const body = document.getElementById('pageBody');
  body.innerHTML = `
    <div class="lp-card mb-3">
      <div class="row g-2">
        <div class="col-md-3"><input type="text" id="histSearch" class="form-control form-control-sm" placeholder="Search app or version..." /></div>
        <div class="col-md-2">
          <select id="histStatus" class="form-select form-select-sm">
            <option value="">All Statuses</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="running">Running</option>
          </select>
        </div>
        <div class="col-md-2">
          <select id="histEnv" class="form-select form-select-sm">
            <option value="">All Environments</option>
            <option value="development">Development</option>
            <option value="staging">Staging</option>
            <option value="production">Production</option>
          </select>
        </div>
        <div class="col-md-3">
          <select id="histSort" class="form-select form-select-sm">
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="duration_desc">Sort: Longest Duration</option>
            <option value="duration_asc">Sort: Shortest Duration</option>
          </select>
        </div>
        <div class="col-md-2"><button id="histFilterBtn" class="btn btn-primary btn-sm w-100">Apply</button></div>
      </div>
    </div>
    <div class="lp-card" id="histTableWrap"></div>
  `;

  const loadHistory = async () => {
    const q = new URLSearchParams();
    const s = document.getElementById('histSearch').value.trim();
    const st = document.getElementById('histStatus').value;
    const env = document.getElementById('histEnv').value;
    const sort = document.getElementById('histSort').value;
    if (s) q.set('search', s);
    if (st) q.set('status', st);
    if (env) q.set('environment', env);
    if (sort) q.set('sort', sort);

    const data = await api.get(`/deployments?${q.toString()}`);
    const wrap = document.getElementById('histTableWrap');
    wrap.innerHTML = `
      <div class="table-responsive">
        <table class="table table-dark-custom align-middle">
          <thead><tr><th>ID</th><th>Application</th><th>Version</th><th>Environment</th><th>Duration</th><th>Triggered By</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            ${
              data.deployments.length === 0
                ? `<tr><td colspan="8" class="text-center text-secondary py-4">No deployments found.</td></tr>`
                : data.deployments
                    .map(
                      (d) => `
                  <tr class="clickable-row hist-dep-row" data-id="${d.id}">
                    <td class="mono text-secondary">#${d.id}</td>
                    <td class="fw-semibold">${d.application_name}</td>
                    <td><code>${d.version}</code></td>
                    <td>${envPill(d.environment)}</td>
                    <td class="mono small">${d.duration_ms ? `${d.duration_ms} ms` : '—'}</td>
                    <td>${d.triggered_by}</td>
                    <td>${statusBadge(d.status)}</td>
                    <td class="small text-secondary">${formatDate(d.started_at)}</td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    `;
    document.querySelectorAll('.hist-dep-row').forEach((row) => {
      row.addEventListener('click', () => openDeploymentDetail(Number(row.dataset.id)));
    });
  };

  document.getElementById('histFilterBtn').addEventListener('click', loadHistory);
  await loadHistory();
}

// 8. Rollback Center
async function renderRollback() {
  try {
    const [appsData, rbData] = await Promise.all([api.get('/applications'), api.get('/rollbacks')]);
    const apps = appsData.applications;
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="lp-card mb-4">
        <h6 class="fw-semibold mb-3"><i class="bi bi-arrow-counterclockwise me-2 text-warning"></i>Safe Deployment Rollback</h6>
        <div class="row g-3 align-items-end">
          <div class="col-md-5">
            <label class="form-label small text-secondary">Select Application</label>
            <select id="rbAppSelect" class="form-select">
              ${apps.map((a) => `<option value="${a.id}">${a.name} (Active: ${a.version})</option>`).join('')}
            </select>
          </div>
          <div class="col-md-5">
            <label class="form-label small text-secondary">Target Successful Deployment</label>
            <select id="rbTargetSelect" class="form-select"></select>
          </div>
          <div class="col-md-2">
            <button id="rbExecuteBtn" class="btn btn-warning w-100 fw-semibold">Rollback</button>
          </div>
        </div>
      </div>

      <div class="lp-card">
        <h6 class="fw-semibold mb-3">Rollback Audit History</h6>
        <div class="table-responsive">
          <table class="table table-dark-custom align-middle">
            <thead><tr><th>ID</th><th>Application</th><th>From</th><th>To</th><th>Triggered By</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              ${
                rbData.rollbacks.length === 0
                  ? `<tr><td colspan="7" class="text-center text-secondary py-4">No rollbacks performed yet.</td></tr>`
                  : rbData.rollbacks
                      .map(
                        (r) => `
                    <tr>
                      <td class="mono text-secondary">#${r.id}</td>
                      <td class="fw-semibold">${r.application_name}</td>
                      <td><code>${r.from_version}</code></td>
                      <td><code class="text-success">${r.to_version}</code></td>
                      <td>${r.triggered_by}</td>
                      <td>${statusBadge(r.status)}</td>
                      <td class="small text-secondary">${formatDate(r.created_at)}</td>
                    </tr>
                  `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const loadCandidates = async () => {
      const appId = document.getElementById('rbAppSelect').value;
      if (!appId) return;
      const res = await api.get(`/rollbacks/candidates/${appId}`);
      const sel = document.getElementById('rbTargetSelect');
      sel.innerHTML =
        res.candidates.length === 0
          ? `<option value="">No successful deployments</option>`
          : res.candidates.map((c) => `<option value="${c.id}">#${c.id} · ${c.version} (${c.environment})</option>`).join('');
    };

    document.getElementById('rbAppSelect').addEventListener('change', loadCandidates);
    await loadCandidates();

    document.getElementById('rbExecuteBtn').addEventListener('click', () => {
      const appId = Number(document.getElementById('rbAppSelect').value);
      const targetId = Number(document.getElementById('rbTargetSelect').value);
      if (!targetId) return showToast('No valid target deployment selected', 'warn');

      confirmAction('Confirm Rollback', 'Revert this application to the selected previous successful version?', async () => {
        const res = await api.post('/rollbacks', { applicationId: appId, targetDeploymentId: targetId });
        showToast(res.message);
        addNotification('Rollback Executed', res.message, 'info');
        renderRollback();
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 9. Analytics
async function renderAnalytics() {
  try {
    const data = await api.get('/analytics');
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="row g-3">
        <div class="col-lg-6">
          <div class="lp-card h-100">
            <h6 class="fw-semibold mb-3">Application-wise Deployments</h6>
            <canvas id="appWiseChart" height="175"></canvas>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="lp-card h-100">
            <h6 class="fw-semibold mb-3">Pipeline Duration Trend (ms)</h6>
            <canvas id="durationChart" height="175"></canvas>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="lp-card h-100">
            <h6 class="fw-semibold mb-3">Deployment Status Distribution</h6>
            <div style="max-height: 260px;" class="d-flex justify-content-center">
              <canvas id="statusDistChart"></canvas>
            </div>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="lp-card h-100">
            <h6 class="fw-semibold mb-3">Deployments by Environment</h6>
            <canvas id="envChart" height="175"></canvas>
          </div>
        </div>
      </div>
    `;

    chartInstances.push(
      new Chart(document.getElementById('appWiseChart').getContext('2d'), {
        type: 'bar',
        data: {
          labels: data.appWise.map((a) => a.name),
          datasets: [
            { label: 'Success', data: data.appWise.map((a) => a.success), backgroundColor: '#10b981', borderRadius: 4 },
            { label: 'Failed', data: data.appWise.map((a) => a.failed), backgroundColor: '#ef4444', borderRadius: 4 },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { labels: { color: '#a1a1aa' } } },
          scales: {
            x: { ticks: { color: '#a1a1aa' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#a1a1aa', stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.05)' } },
          },
        },
      })
    );

    chartInstances.push(
      new Chart(document.getElementById('durationChart').getContext('2d'), {
        type: 'line',
        data: {
          labels: data.durationTrend.map((d) => d.label),
          datasets: [
            {
              label: 'Duration (ms)',
              data: data.durationTrend.map((d) => d.duration_ms),
              borderColor: '#6366f1',
              backgroundColor: 'rgba(99, 102, 241, 0.15)',
              fill: true,
              tension: 0.3,
            },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { labels: { color: '#a1a1aa' } } },
          scales: {
            x: { ticks: { color: '#a1a1aa' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#a1a1aa' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          },
        },
      })
    );

    chartInstances.push(
      new Chart(document.getElementById('statusDistChart').getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: ['Success', 'Failed', 'Running'],
          datasets: [
            {
              data: [data.statusDistribution.success, data.statusDistribution.failed, data.statusDistribution.running],
              backgroundColor: ['#10b981', '#ef4444', '#f59e0b'],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { labels: { color: '#a1a1aa' } } },
        },
      })
    );

    chartInstances.push(
      new Chart(document.getElementById('envChart').getContext('2d'), {
        type: 'bar',
        data: {
          labels: ['Development', 'Staging', 'Production'],
          datasets: [
            {
              label: 'Deployments',
              data: [data.envBreakdown.development, data.envBreakdown.staging, data.envBreakdown.production],
              backgroundColor: ['#71717a', '#3b82f6', '#a855f7'],
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#a1a1aa' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#a1a1aa', stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.05)' } },
          },
        },
      })
    );
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 10. DevOps Blueprint & Architecture
function renderArchitecture() {
  const body = document.getElementById('pageBody');
  body.innerHTML = `
    <div class="lp-card mb-4">
      <h6 class="fw-semibold mb-3"><i class="bi bi-diagram-2 me-2 text-primary"></i>3-Tier System &amp; Docker Compose Topology</h6>
      <div class="row g-3 align-items-center">
        <div class="col-md-4">
          <div class="arch-node">
            <i class="bi bi-window-desktop fs-3 text-info mb-2"></i>
            <div class="fw-semibold">Presentation Layer</div>
            <div class="small text-secondary mt-1">HTML5 · CSS3 · Bootstrap 5 · Chart.js</div>
            <div class="small text-muted mt-1">Dark SaaS Control Plane UI</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="arch-node">
            <i class="bi bi-server fs-3 text-primary mb-2"></i>
            <div class="fw-semibold">launchpad-app (Node.js 20)</div>
            <div class="small text-secondary mt-1">Express REST API · JWT · Pipeline Engine</div>
            <div class="small text-success mt-1">Non-root Alpine Container · Port 5000</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="arch-node">
            <i class="bi bi-database fs-3 text-success mb-2"></i>
            <div class="fw-semibold">launchpad-postgres (PG 16)</div>
            <div class="small text-secondary mt-1">7 Relational Tables · Persistent Volume</div>
            <div class="small text-muted mt-1">Bridge Network: launchpad-net</div>
          </div>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-md-6">
        <div class="lp-card h-100">
          <h6 class="fw-semibold mb-3"><i class="bi bi-git me-2 text-warning"></i>Module I &amp; II: Git &amp; Testing</h6>
          <ul class="list-unstyled small text-secondary d-flex flex-column gap-2 mb-0">
            <li><i class="bi bi-check-circle text-success me-2"></i>Branches configured: <code>master</code>, <code>feature/pipeline-ui</code>, <code>feature/monitoring-dashboard</code></li>
            <li><i class="bi bi-check-circle text-success me-2"></i>Automated Jest + Supertest API test suite (<code>tests/api.test.js</code>)</li>
            <li><i class="bi bi-check-circle text-success me-2"></i>Safe controlled deployment engine without arbitrary shell execution</li>
          </ul>
        </div>
      </div>
      <div class="col-md-6">
        <div class="lp-card h-100">
          <h6 class="fw-semibold mb-3"><i class="bi bi-github me-2 text-light"></i>Module III &amp; IV: GitHub Actions &amp; Docker</h6>
          <ul class="list-unstyled small text-secondary d-flex flex-column gap-2 mb-0">
            <li><i class="bi bi-check-circle text-success me-2"></i>Workflow: <code>.github/workflows/ci.yml</code> (Checkout &rarr; Node 20 &rarr; Test &rarr; Docker Build &rarr; Push)</li>
            <li><i class="bi bi-check-circle text-success me-2"></i>Docker Healthchecks configured in both <code>Dockerfile</code> and <code>docker-compose.yml</code></li>
            <li><i class="bi bi-check-circle text-success me-2"></i>Named volume <code>launchpad_pgdata</code> preserves PostgreSQL state across restarts</li>
          </ul>
        </div>
      </div>
    </div>
  `;
}

// App Bootstrap
document.addEventListener('DOMContentLoaded', () => {
  initAuth();

  document.querySelectorAll('.nav-item-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  document.getElementById('sidebarToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  document.getElementById('quickDeployTopBtn').addEventListener('click', () => navigateTo('pipeline'));

  document.getElementById('clearNotifsBtn').addEventListener('click', () => {
    notifications.length = 0;
    renderNotifications();
  });

  document.getElementById('appForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('appId').value;
    const payload = {
      name: document.getElementById('appName').value,
      description: document.getElementById('appDesc').value,
      environment: document.getElementById('appEnv').value,
      version: document.getElementById('appVersion').value,
    };
    try {
      if (id) {
        await api.put(`/applications/${id}`, payload);
        showToast('Application updated');
      } else {
        await api.post('/applications', payload);
        showToast('Application registered');
      }
      bootstrap.Modal.getOrCreateInstance(document.getElementById('appModal')).hide();
      renderApplications();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  if (api.getToken()) {
    showAppShell();
  }
});
