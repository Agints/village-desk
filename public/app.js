const state = {
  meta: { categories: [], departments: [], statuses: [], priorities: [] },
  requests: []
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadMeta() {
  const res = await fetch('/api/meta');
  state.meta = await res.json();

  const catSelect = document.getElementById('intake-category');
  catSelect.innerHTML = state.meta.categories
    .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
    .join('');

  const deptFilter = document.getElementById('filter-dept');
  deptFilter.innerHTML =
    '<option value="">All Departments</option>' +
    state.meta.departments
      .map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`)
      .join('');

  const statusFilter = document.getElementById('filter-status');
  statusFilter.innerHTML =
    '<option value="">All Statuses</option>' +
    state.meta.statuses
      .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s.replace('_', ' '))}</option>`)
      .join('');
}

async function loadRequests() {
  const params = new URLSearchParams();
  const q = document.getElementById('filter-q').value.trim();
  const dept = document.getElementById('filter-dept').value;
  const status = document.getElementById('filter-status').value;

  if (q) params.set('q', q);
  if (dept) params.set('department', dept);
  if (status) params.set('status', status);

  const res = await fetch(`/api/requests?${params.toString()}`);
  const data = await res.json();
  state.requests = data.requests || [];

  document.getElementById('m-total').textContent = data.summary?.total ?? 0;
  document.getElementById('m-open').textContent = data.summary?.open_count ?? 0;
  document.getElementById('m-active').textContent = data.summary?.active_count ?? 0;
  document.getElementById('m-resolved').textContent = data.summary?.resolved_count ?? 0;

  renderQueue();
}

function renderQueue() {
  const tbody = document.getElementById('queue-body');
  if (!state.requests.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">No service requests match the current filter.</td></tr>';
    return;
  }

  tbody.innerHTML = state.requests
    .map((r) => {
      const deptOptions = state.meta.departments
        .map(
          (d) =>
            `<option value="${escapeHtml(d)}" ${d === r.department ? 'selected' : ''}>${escapeHtml(d)}</option>`
        )
        .join('');

      const statusOptions = state.meta.statuses
        .map(
          (s) =>
            `<option value="${escapeHtml(s)}" ${s === r.status ? 'selected' : ''}>${escapeHtml(s.replace('_', ' '))}</option>`
        )
        .join('');

      return `
        <tr data-ticket="${escapeHtml(r.ticket_id)}">
          <td>
            <span class="ticket-id">${escapeHtml(r.ticket_id)}</span>
            <span class="subtext">${escapeHtml(r.priority)}</span>
          </td>
          <td>
            <strong>${escapeHtml(r.title)}</strong>
            <span class="subtext">${escapeHtml(r.category)}</span>
          </td>
          <td>${escapeHtml(r.location)}</td>
          <td><select class="row-dept">${deptOptions}</select></td>
          <td>
            <select class="row-status">${statusOptions}</select>
          </td>
          <td><button type="button" class="btn btn-sm row-save">Save</button></td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('.row-save').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tr = btn.closest('tr');
      const ticketId = tr.dataset.ticket;
      const department = tr.querySelector('.row-dept').value;
      const status = tr.querySelector('.row-status').value;

      btn.disabled = true;
      btn.textContent = 'Saving...';
      await fetch(`/api/requests/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ department, status })
      });
      await loadRequests();
    });
  });
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    document.getElementById(`view-${tab.dataset.view}`).classList.add('active');
  });
});

document.getElementById('filter-q').addEventListener('input', loadRequests);
document.getElementById('filter-dept').addEventListener('change', loadRequests);
document.getElementById('filter-status').addEventListener('change', loadRequests);

document.getElementById('intake-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const feedback = document.getElementById('intake-feedback');
  const payload = Object.fromEntries(new FormData(form).entries());

  const res = await fetch('/api/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    const created = await res.json();
    feedback.textContent = `Submitted successfully — Ticket ID: ${created.ticket_id}`;
    form.reset();
    await loadRequests();
  } else {
    const err = await res.json();
    feedback.textContent = err.error || 'Submission failed';
  }
});

document.getElementById('tracker-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ticketId = document.getElementById('tracker-id').value.trim();
  const box = document.getElementById('tracker-result');
  const res = await fetch(`/api/requests/${encodeURIComponent(ticketId)}`);

  if (!res.ok) {
    box.className = 'tracker-card muted';
    box.textContent = `No service request found for "${ticketId}".`;
    return;
  }

  const r = await res.json();
  box.className = 'tracker-card';
  box.innerHTML = `
    <div><strong>${escapeHtml(r.ticket_id)}</strong> — <span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status.replace('_', ' '))}</span></div>
    <p><strong>${escapeHtml(r.title)}</strong> (${escapeHtml(r.category)})</p>
    <p>${escapeHtml(r.description)}</p>
    <p><strong>Location:</strong> ${escapeHtml(r.location)} | <strong>Department:</strong> ${escapeHtml(r.department)} | <strong>Priority:</strong> ${escapeHtml(r.priority)}</p>
    <p><strong>Staff Notes:</strong> ${escapeHtml(r.staff_notes || 'No staff notes recorded yet.')}</p>
  `;
});

loadMeta().then(loadRequests);
