/* global api, bootstrap, Chart */

let currentPage = 'overview';
let pipelinePollTimer = null;
let activeDeploymentId = null;
let chartInstances = [];

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const bg = type === 'error' ? 'text-bg-danger' : type === 'warn' ? 'text-bg-warning' : 'text-bg-success';
  const el = document.createElement('div');
  el.className = `toast align-items-center ${bg} border-0`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${message}</div>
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
      : 'bi-clock';
  return `<span class="status-badge status-${s}"><i class="bi ${icon}"></i> ${s}</span>`;
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

function clearCharts() {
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
    document.getElementById('userBadge').textContent = `Signed in as ${user.username} (${user.role})`;
  }
  navigateTo('overview');
}

function navigateTo(page) {
  currentPage = page;
  if (pipelinePollTimer) {
    clearInterval(pipelinePollTimer);
    pipelinePollTimer = null;
  }
  clearCharts();

  document.querySelectorAll('.nav-item-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });

  const titles = {
    overview: 'Overview',
    applications: 'Applications',
    pipeline: 'CI/CD Pipeline',
    history: 'Deployment History',
    monitoring: 'Monitoring & Health',
    logs: 'Logs Management',
    rollback: 'Rollback Management',
    analytics: 'Analytics',
  };
  document.getElementById('pageTitle').textContent = titles[page] || 'Overview';
  document.getElementById('sidebar').classList.remove('open');

  const body = document.getElementById('pageBody');
  body.innerHTML = `<div class="text-center py-5 text-secondary"><div class="spinner-border spinner-border-sm me-2"></div>Loading...</div>`;

  if (page === 'overview') renderOverview();
  else if (page === 'applications') renderApplications();
  else if (page === 'pipeline') renderPipeline();
  else if (page === 'history') renderHistory();
  else if (page === 'monitoring') renderMonitoring();
  else if (page === 'logs') renderLogs();
  else if (page === 'rollback') renderRollback();
  else if (page === 'analytics') renderAnalytics();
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
          <div class="lp-card">
            <div class="text-secondary small mb-1">Total Applications</div>
            <div class="kpi-value">${s.totalApps}</div>
            <div class="small text-success mt-1">${s.runningServices} healthy services</div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="lp-card">
            <div class="text-secondary small mb-1">Successful Deployments</div>
            <div class="kpi-value text-success">${s.successfulDeployments}</div>
            <div class="small text-secondary mt-1">Out of ${s.totalDeployments} total</div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="lp-card">
            <div class="text-secondary small mb-1">Failed Deployments</div>
            <div class="kpi-value text-danger">${s.failedDeployments}</div>
            <div class="small text-secondary mt-1">Requires attention</div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="lp-card">
            <div class="text-secondary small mb-1">Deployment Success Rate</div>
            <div class="kpi-value text-primary">${s.successRate}%</div>
            <div class="small text-secondary mt-1">Across all environments</div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-7">
          <div class="lp-card h-100">
            <h6 class="fw-semibold mb-3">Build & Deployment History</h6>
            <canvas id="overviewChart" height="140"></canvas>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="lp-card h-100">
            <h6 class="fw-semibold mb-3">Application Health Overview</h6>
            <div class="d-flex flex-column gap-2">
              ${appsData.applications
                .map(
                  (app) => `
                <div class="d-flex align-items-center justify-content-between p-2 rounded" style="background: var(--bg-elevated);">
                  <div>
                    <div class="fw-semibold">${app.name}</div>
                    <div class="small text-secondary">${app.environment} · ${app.version}</div>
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
        <h6 class="fw-semibold mb-3">Recent Deployment Activity</h6>
        <div class="table-responsive">
          <table class="table table-dark-custom align-middle">
            <thead>
              <tr><th>ID</th><th>Application</th><th>Version</th><th>Environment</th><th>Status</th><th>Started</th></tr>
            </thead>
            <tbody>
              ${analytics.recentActivity
                .map(
                  (d) => `
                <tr>
                  <td>#${d.id}</td>
                  <td class="fw-semibold">${d.application_name}</td>
                  <td><code>${d.version}</code></td>
                  <td class="text-capitalize">${d.environment}</td>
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

    const ctx = document.getElementById('overviewChart').getContext('2d');
    chartInstances.push(
      new Chart(ctx, {
        type: 'bar',
        data: {
          labels: analytics.appWise.map((a) => a.name),
          datasets: [
            { label: 'Success', data: analytics.appWise.map((a) => a.success), backgroundColor: '#10b981' },
            { label: 'Failed', data: analytics.appWise.map((a) => a.failed), backgroundColor: '#ef4444' },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { labels: { color: '#a1a1aa' } } },
          scales: {
            x: { ticks: { color: '#a1a1aa' }, grid: { color: '#27272a' } },
            y: { ticks: { color: '#a1a1aa', stepSize: 1 }, grid: { color: '#27272a' } },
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
      <div class="d-flex justify-content-between align-items-center mb-3">
        <div class="text-secondary small">Manage registered services and trigger one-click deployments.</div>
        <button class="btn btn-primary btn-sm" id="addAppBtn"><i class="bi bi-plus-lg me-1"></i> Add Application</button>
      </div>
      <div class="lp-card">
        ${
          apps.length === 0
            ? `<div class="text-center py-4 text-secondary">No applications registered yet.</div>`
            : `<div class="table-responsive">
                <table class="table table-dark-custom align-middle">
                  <thead>
                    <tr><th>Name</th><th>Environment</th><th>Version</th><th>Status</th><th>Last Deployed</th><th class="text-end">Actions</th></tr>
                  </thead>
                  <tbody>
                    ${apps
                      .map(
                        (a) => `
                      <tr>
                        <td>
                          <div class="fw-semibold">${a.name}</div>
                          <div class="small text-secondary">${a.description || 'No description'}</div>
                        </td>
                        <td class="text-capitalize">${a.environment}</td>
                        <td><code>${a.version}</code></td>
                        <td>${statusBadge(a.status)}</td>
                        <td class="small text-secondary">${formatDate(a.last_deployed_at)}</td>
                        <td class="text-end">
                          <button class="btn btn-sm btn-outline-primary me-1 deploy-app-btn" data-id="${a.id}"><i class="bi bi-rocket-takeoff"></i> Deploy</button>
                          <button class="btn btn-sm btn-outline-secondary me-1 edit-app-btn" data-id="${a.id}"><i class="bi bi-pencil"></i></button>
                          <button class="btn btn-sm btn-outline-danger delete-app-btn" data-id="${a.id}" data-name="${a.name}"><i class="bi bi-trash"></i></button>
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
      btn.addEventListener('click', () => {
        navigateTo('pipeline');
        setTimeout(() => {
          const sel = document.getElementById('pipeAppSelect');
          if (sel) sel.value = btn.dataset.id;
        }, 150);
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAppModal(app = null) {
  document.getElementById('appModalTitle').textContent = app ? 'Edit Application' : 'Add Application';
  document.getElementById('appId').value = app ? app.id : '';
  document.getElementById('appName').value = app ? app.name : '';
  document.getElementById('appDesc').value = app ? app.description || '' : '';
  document.getElementById('appEnv').value = app ? app.environment : 'development';
  document.getElementById('appVersion').value = app ? app.version : 'v1.0.0';
  bootstrap.Modal.getOrCreateInstance(document.getElementById('appModal')).show();
}

// 3. CI/CD Pipeline
async function renderPipeline() {
  try {
    const appsData = await api.get('/applications');
    const apps = appsData.applications;
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="lp-card mb-4">
        <h6 class="fw-semibold mb-3">Trigger Controlled Deployment</h6>
        <form id="triggerDeployForm" class="row g-3 align-items-end">
          <div class="col-md-3">
            <label class="form-label small text-secondary">Application</label>
            <select class="form-select" id="pipeAppSelect" required>
              ${apps.map((a) => `<option value="${a.id}">${a.name} (${a.version})</option>`).join('')}
            </select>
          </div>
          <div class="col-md-2">
            <label class="form-label small text-secondary">Target Version</label>
            <input type="text" class="form-control" id="pipeVersion" value="v1.0.1" required />
          </div>
          <div class="col-md-2">
            <label class="form-label small text-secondary">Environment</label>
            <select class="form-select" id="pipeEnv">
              <option value="development">Development</option>
              <option value="staging">Staging</option>
              <option value="production">Production</option>
            </select>
          </div>
          <div class="col-md-3">
            <div class="form-check form-switch mb-2">
              <input class="form-check-input" type="checkbox" id="simulateFailureToggle" />
              <label class="form-check-label small text-warning" for="simulateFailureToggle">Simulate Test Failure</label>
            </div>
          </div>
          <div class="col-md-2">
            <button type="submit" class="btn btn-primary w-100"><i class="bi bi-play-fill me-1"></i> Deploy</button>
          </div>
        </form>
      </div>

      <div class="lp-card mb-4" id="pipelineVisualCard">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h6 class="fw-semibold mb-0">Pipeline Stages</h6>
          <span id="pipelineOverallBadge" class="small text-secondary">Select an app and click Deploy</span>
        </div>
        <div class="pipeline-grid" id="pipelineStagesGrid">
          ${['Source Code', 'Build', 'Automated Testing', 'Artifact Creation', 'Deployment', 'Health Check']
            .map(
              (name, idx) => `
            <div class="stage-card">
              <div class="small text-secondary mb-1">Stage ${idx + 1}</div>
              <div class="fw-semibold mb-2">${name}</div>
              ${statusBadge('pending')}
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="lp-card">
        <h6 class="fw-semibold mb-2">Live Execution Logs</h6>
        <div class="log-console" id="pipelineLogsConsole">
          <div class="text-secondary">Waiting for deployment execution...</div>
        </div>
      </div>
    `;

    document.getElementById('triggerDeployForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.post('/deployments', {
          applicationId: Number(document.getElementById('pipeAppSelect').value),
          version: document.getElementById('pipeVersion').value,
          environment: document.getElementById('pipeEnv').value,
          simulateFailure: document.getElementById('simulateFailureToggle').checked,
        });
        activeDeploymentId = res.deployment.id;
        showToast(`Deployment #${activeDeploymentId} started!`);
        pollDeployment(activeDeploymentId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function pollDeployment(deploymentId) {
  if (pipelinePollTimer) clearInterval(pipelinePollTimer);

  const fetchAndRender = async () => {
    try {
      const data = await api.get(`/deployments/${deploymentId}`);
      const { deployment, stages, logs } = data;

      const badgeEl = document.getElementById('pipelineOverallBadge');
      if (badgeEl) {
        badgeEl.innerHTML = `Deployment #${deployment.id} · ${statusBadge(deployment.status)}`;
      }

      const grid = document.getElementById('pipelineStagesGrid');
      if (grid) {
        grid.innerHTML = stages
          .map(
            (s) => `
          <div class="stage-card stage-${s.status}">
            <div class="small text-secondary mb-1">Stage ${s.stage_order}</div>
            <div class="fw-semibold mb-2">${s.stage_name}</div>
            ${statusBadge(s.status)}
            <div class="small text-secondary mt-2">${s.duration_ms ? `${s.duration_ms} ms` : '—'}</div>
            ${s.error_message ? `<div class="small text-danger mt-1">${s.error_message}</div>` : ''}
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
        showToast(
          deployment.status === 'success'
            ? `Deployment #${deployment.id} succeeded!`
            : `Deployment #${deployment.id} failed!`,
          deployment.status === 'success' ? 'success' : 'error'
        );
      }
    } catch (_err) {
      clearInterval(pipelinePollTimer);
    }
  };

  await fetchAndRender();
  pipelinePollTimer = setInterval(fetchAndRender, 700);
}

// 4. Deployment History
async function renderHistory() {
  const body = document.getElementById('pageBody');
  body.innerHTML = `
    <div class="lp-card mb-3">
      <div class="row g-2">
        <div class="col-md-4"><input type="text" id="histSearch" class="form-control form-control-sm" placeholder="Search app or version..." /></div>
        <div class="col-md-3">
          <select id="histStatus" class="form-select form-select-sm">
            <option value="">All Statuses</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="running">Running</option>
          </select>
        </div>
        <div class="col-md-3">
          <select id="histEnv" class="form-select form-select-sm">
            <option value="">All Environments</option>
            <option value="development">Development</option>
            <option value="staging">Staging</option>
            <option value="production">Production</option>
          </select>
        </div>
        <div class="col-md-2"><button id="histFilterBtn" class="btn btn-primary btn-sm w-100">Filter</button></div>
      </div>
    </div>
    <div class="lp-card" id="histTableWrap"></div>
  `;

  const loadHistory = async () => {
    const q = new URLSearchParams();
    const s = document.getElementById('histSearch').value.trim();
    const st = document.getElementById('histStatus').value;
    const env = document.getElementById('histEnv').value;
    if (s) q.set('search', s);
    if (st) q.set('status', st);
    if (env) q.set('environment', env);

    const data = await api.get(`/deployments?${q.toString()}`);
    const wrap = document.getElementById('histTableWrap');
    wrap.innerHTML = `
      <div class="table-responsive">
        <table class="table table-dark-custom align-middle">
          <thead><tr><th>ID</th><th>Application</th><th>Version</th><th>Env</th><th>Duration</th><th>Triggered By</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            ${
              data.deployments.length === 0
                ? `<tr><td colspan="8" class="text-center text-secondary py-4">No deployments found.</td></tr>`
                : data.deployments
                    .map(
                      (d) => `
                  <tr>
                    <td>#${d.id}</td>
                    <td class="fw-semibold">${d.application_name}</td>
                    <td><code>${d.version}</code></td>
                    <td class="text-capitalize">${d.environment}</td>
                    <td>${d.duration_ms ? `${d.duration_ms} ms` : '—'}</td>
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
  };

  document.getElementById('histFilterBtn').addEventListener('click', loadHistory);
  await loadHistory();
}

// 5. Monitoring
async function renderMonitoring() {
  try {
    const data = await api.get('/monitoring');
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <div class="small text-secondary"><i class="bi bi-info-circle me-1"></i>${data.note}</div>
        <button class="btn btn-primary btn-sm" id="runHealthBtn"><i class="bi bi-heart-pulse me-1"></i> Run Health Check</button>
      </div>
      <div class="row g-3 mb-4">
        ${data.services
          .map(
            (s) => `
          <div class="col-md-4">
            <div class="lp-card">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <div class="fw-semibold">${s.application_name}</div>
                ${statusBadge(s.health_status)}
              </div>
              <div class="small text-secondary mb-3">${s.environment} · ${s.version}</div>
              <div class="mb-2">
                <div class="d-flex justify-content-between small"><span>CPU (Simulated)</span><span>${s.cpu_usage}%</span></div>
                <div class="progress" style="height: 6px;"><div class="progress-bar bg-primary" style="width: ${s.cpu_usage}%"></div></div>
              </div>
              <div class="mb-2">
                <div class="d-flex justify-content-between small"><span>Memory (Simulated)</span><span>${s.memory_usage}%</span></div>
                <div class="progress" style="height: 6px;"><div class="progress-bar bg-info" style="width: ${s.memory_usage}%"></div></div>
              </div>
              <div class="small text-secondary mt-2">Uptime: <strong class="text-success">${s.uptime_percent}%</strong></div>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
      <div class="lp-card">
        <h6 class="fw-semibold mb-3">Recent Incidents (Failed Deployments)</h6>
        ${
          data.incidents.length === 0
            ? `<div class="text-secondary small">No recent incidents recorded.</div>`
            : `<ul class="list-group list-group-flush">
                ${data.incidents
                  .map(
                    (i) => `<li class="list-group-item bg-transparent text-light border-secondary-subtle d-flex justify-content-between">
                      <span>#${i.deployment_id} · <strong>${i.application_name}</strong> (${i.version})</span>
                      <span class="small text-secondary">${formatDate(i.started_at)}</span>
                    </li>`
                  )
                  .join('')}
              </ul>`
        }
      </div>
    `;

    document.getElementById('runHealthBtn').addEventListener('click', async () => {
      await api.post('/monitoring/check', {});
      showToast('Health check completed');
      renderMonitoring();
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 6. Logs
async function renderLogs() {
  const body = document.getElementById('pageBody');
  body.innerHTML = `
    <div class="lp-card mb-3">
      <div class="row g-2">
        <div class="col-md-4">
          <select id="logLevelFilter" class="form-select form-select-sm">
            <option value="">All Levels</option>
            <option value="INFO">INFO</option>
            <option value="WARN">WARN</option>
            <option value="ERROR">ERROR</option>
          </select>
        </div>
        <div class="col-md-4">
          <input type="number" id="logDepFilter" class="form-control form-control-sm" placeholder="Filter by Deployment ID" />
        </div>
        <div class="col-md-4">
          <button id="logFilterBtn" class="btn btn-primary btn-sm w-100">Apply Filters</button>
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
  await loadLogs();
}

// 7. Rollback
async function renderRollback() {
  try {
    const [appsData, rbData] = await Promise.all([api.get('/applications'), api.get('/rollbacks')]);
    const apps = appsData.applications;
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="lp-card mb-4">
        <h6 class="fw-semibold mb-3">Safe Deployment Rollback</h6>
        <div class="row g-3 align-items-end">
          <div class="col-md-5">
            <label class="form-label small text-secondary">Select Application</label>
            <select id="rbAppSelect" class="form-select">
              ${apps.map((a) => `<option value="${a.id}">${a.name} (Current: ${a.version})</option>`).join('')}
            </select>
          </div>
          <div class="col-md-5">
            <label class="form-label small text-secondary">Previous Successful Version</label>
            <select id="rbTargetSelect" class="form-select"></select>
          </div>
          <div class="col-md-2">
            <button id="rbExecuteBtn" class="btn btn-warning w-100 fw-semibold">Rollback</button>
          </div>
        </div>
      </div>

      <div class="lp-card">
        <h6 class="fw-semibold mb-3">Rollback History</h6>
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
                      <td>#${r.id}</td>
                      <td class="fw-semibold">${r.application_name}</td>
                      <td><code>${r.from_version}</code></td>
                      <td><code>${r.to_version}</code></td>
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

      confirmAction('Confirm Rollback', 'Are you sure you want to roll back the active version of this application?', async () => {
        const res = await api.post('/rollbacks', { applicationId: appId, targetDeploymentId: targetId });
        showToast(res.message);
        renderRollback();
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 8. Analytics
async function renderAnalytics() {
  try {
    const data = await api.get('/analytics');
    const body = document.getElementById('pageBody');

    body.innerHTML = `
      <div class="row g-3">
        <div class="col-lg-6">
          <div class="lp-card">
            <h6 class="fw-semibold mb-3">Application-wise Deployments</h6>
            <canvas id="appWiseChart" height="180"></canvas>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="lp-card">
            <h6 class="fw-semibold mb-3">Deployment Status Distribution</h6>
            <canvas id="statusDistChart" height="180"></canvas>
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
            { label: 'Success', data: data.appWise.map((a) => a.success), backgroundColor: '#10b981' },
            { label: 'Failed', data: data.appWise.map((a) => a.failed), backgroundColor: '#ef4444' },
          ],
        },
        options: {
          responsive: true,
          plugins: { legend: { labels: { color: '#a1a1aa' } } },
          scales: {
            x: { ticks: { color: '#a1a1aa' }, grid: { color: '#27272a' } },
            y: { ticks: { color: '#a1a1aa', stepSize: 1 }, grid: { color: '#27272a' } },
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
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// App Form Submit & Bootstrap
document.addEventListener('DOMContentLoaded', () => {
  initAuth();

  document.querySelectorAll('.nav-item-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  document.getElementById('sidebarToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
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
        showToast('Application created');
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
