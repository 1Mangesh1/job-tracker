// ─── Config ───
const STORAGE_KEY = 'job_tracker_api_url';
const LOCAL_KEY   = 'job_tracker_local';

let API_URL = localStorage.getItem(STORAGE_KEY) || '';
let entries = [];
let editingId = null;

// ─── Init ───
document.addEventListener('DOMContentLoaded', () => {
  // Set today as default date
  document.getElementById('f-date').valueAsDate = new Date();

  // Check config
  if (!API_URL) {
    document.getElementById('configBanner').classList.add('show');
  }

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
      if (btn.dataset.tab === 'view') loadEntries();
    });
  });

  // Search & filter
  document.getElementById('searchInput').addEventListener('input', renderCards);
  document.getElementById('filterStatus').addEventListener('change', renderCards);

  // Close modal on overlay click
  document.getElementById('editModal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Load local cache
  const cached = localStorage.getItem(LOCAL_KEY);
  if (cached) {
    entries = JSON.parse(cached);
    updateStats();
  }
});

function saveApiUrl() {
  const url = document.getElementById('apiUrlInput').value.trim();
  if (!url) return;
  API_URL = url;
  localStorage.setItem(STORAGE_KEY, url);
  document.getElementById('configBanner').classList.remove('show');
  toast('Connected!');
  loadEntries();
}

// ─── API helpers ───
// Google Apps Script redirects all requests (302).
// Using text/plain avoids CORS preflight (OPTIONS) which Apps Script can't handle.
async function apiGet(params = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = API_URL + (qs ? '?' + qs : '');
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.text();
  try { return JSON.parse(text); }
  catch { throw new Error('Non-JSON response: ' + text.slice(0, 100)); }
}

async function apiPost(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.text();
  try { return JSON.parse(text); }
  catch { throw new Error('Non-JSON response: ' + text.slice(0, 100)); }
}

// ─── Add Entry ───
async function addEntry() {
  const company = document.getElementById('f-company').value.trim();
  const role    = document.getElementById('f-role').value.trim();
  if (!company || !role) { toast('Company & Role required'); return; }

  const payload = {
    action: 'add',
    company,
    role,
    job_url:      document.getElementById('f-url').value.trim(),
    platform:     document.getElementById('f-platform').value,
    status:       document.getElementById('f-status').value,
    date_applied: document.getElementById('f-date').value,
    ctc_range:    document.getElementById('f-ctc').value.trim(),
    notes:        document.getElementById('f-notes').value.trim(),
  };

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = 'Saving...';

  // Save locally first (offline-friendly)
  const localEntry = {
    id: 'local-' + Date.now(),
    ...payload,
    last_updated: new Date().toISOString(),
  };
  entries.unshift(localEntry);
  cacheLocal();
  updateStats();

  if (API_URL) {
    try {
      const res = await apiPost(payload);
      if (res.success) {
        localEntry.id = res.id;
        cacheLocal();
      }
    } catch (e) {
      console.warn('API save failed, kept locally:', e);
      toast('Saved locally (Sheet sync failed)');
    }
  }

  btn.disabled = false;
  btn.textContent = 'Log Application';
  clearForm();
  toast('Logged: ' + company);
}

// ─── Load Entries ───
async function loadEntries() {
  const list = document.getElementById('cardList');
  if (!API_URL) {
    renderCards();
    return;
  }

  list.innerHTML = '<div class="loading"><div class="spinner"></div>Fetching...</div>';

  try {
    const res = await apiGet();
    if (res.success) {
      entries = res.data.reverse(); // newest first
      cacheLocal();
      updateStats();
    } else {
      toast('Sheet returned error');
    }
  } catch (e) {
    console.warn('Fetch failed, using local cache:', e);
    if (entries.length) {
      toast('Offline — showing cached data');
    } else {
      toast('Cannot reach Sheet');
    }
  }
  renderCards();
}

// ─── Render ───
function renderCards() {
  const list   = document.getElementById('cardList');
  const query  = (document.getElementById('searchInput').value || '').toLowerCase();
  const status = document.getElementById('filterStatus').value;

  let filtered = entries;
  if (status === 'needs-followup') {
    filtered = filtered.filter(e => needsFollowup(e));
  } else if (status !== 'all') {
    filtered = filtered.filter(e => e.status === status);
  }
  if (query) filtered = filtered.filter(e =>
    (e.company || '').toLowerCase().includes(query) ||
    (e.role || '').toLowerCase().includes(query)
  );

  if (!filtered.length) {
    list.innerHTML = '<div class="empty"><span>&#128204;</span>No applications found</div>';
    return;
  }

  list.innerHTML = filtered.map(e => `
    <div class="card" onclick="openEdit('${e.id}')">
      <div class="card-top">
        <span class="card-company">${esc(e.company)}</span>
        <span class="badge badge-${(e.status || 'applied').toLowerCase()}">${esc(e.status || 'Applied')}</span>
        ${needsFollowup(e) ? '<span class="badge badge-followup">Follow up</span>' : ''}
      </div>
      <div class="card-role">${esc(e.role)}${e.ctc_range ? ' · ' + esc(e.ctc_range) : ''}</div>
      <div class="card-meta">
        ${e.platform ? '<span>' + esc(e.platform) + '</span>' : ''}
        <span>${formatDate(e.date_applied)}</span>
        ${e.job_url ? '<span><a href="' + esc(e.job_url) + '" target="_blank" onclick="event.stopPropagation()" style="color:var(--accent);">Link ↗</a></span>' : ''}
        ${e.followed_up ? '<span style="color:var(--green);">Followed up ' + formatDate(e.followed_up_date) + '</span>' : ''}
      </div>
    </div>
  `).join('');
}

// ─── Edit Modal ───
function openEdit(id) {
  const entry = entries.find(e => e.id === id);
  if (!entry) return;
  editingId = id;
  document.getElementById('m-company').value = entry.company || '';
  document.getElementById('m-status').value  = entry.status || 'Applied';
  document.getElementById('m-ctc').value     = entry.ctc_range || '';
  document.getElementById('m-notes').value   = entry.notes || '';
  
  const followBtn = document.getElementById('m-followup');
  const followDate = document.getElementById('m-followup-date');
  if (entry.followed_up) {
    followBtn.classList.add('active');
    followBtn.setAttribute('aria-pressed', 'true');
    followBtn.querySelector('.followup-label').textContent = 'Followed up';
    followDate.textContent = entry.followed_up_date ? formatDate(entry.followed_up_date) : '';
  } else {
    followBtn.classList.remove('active');
    followBtn.setAttribute('aria-pressed', 'false');
    followBtn.querySelector('.followup-label').textContent = 'Not yet';
    followDate.textContent = '';
  }
  
  document.getElementById('editModal').classList.add('open');
}

function closeModal() {
  document.getElementById('editModal').classList.remove('open');
  editingId = null;
}

function toggleFollowup() {
  const btn = document.getElementById('m-followup');
  const dateEl = document.getElementById('m-followup-date');
  const isActive = btn.classList.toggle('active');
  btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  if (isActive) {
    btn.querySelector('.followup-label').textContent = 'Followed up';
    dateEl.textContent = formatDate(new Date().toISOString().split('T')[0]);
  } else {
    btn.querySelector('.followup-label').textContent = 'Not yet';
    dateEl.textContent = '';
  }
}

async function saveUpdate() {
  if (!editingId) return;
  const payload = {
    action: 'update',
    id: editingId,
    status:    document.getElementById('m-status').value,
    ctc_range: document.getElementById('m-ctc').value.trim(),
    notes:     document.getElementById('m-notes').value.trim(),
    followed_up: document.getElementById('m-followup').classList.contains('active'),
    followed_up_date: document.getElementById('m-followup').classList.contains('active')
      ? new Date().toISOString().split('T')[0] : '',
  };

  // Update local
  const idx = entries.findIndex(e => e.id === editingId);
  if (idx > -1) {
    entries[idx].status    = payload.status;
    entries[idx].ctc_range = payload.ctc_range;
    entries[idx].notes     = payload.notes;
    entries[idx].followed_up = payload.followed_up;
    entries[idx].followed_up_date = payload.followed_up_date;
    entries[idx].last_updated = new Date().toISOString();
    cacheLocal();
    updateStats();
    renderCards();
  }

  if (API_URL) {
    try { await apiPost(payload); } catch (e) { console.warn('Update failed:', e); }
  }

  closeModal();
  toast('Updated!');
}

async function deleteEntry() {
  if (!editingId) return;
  if (!confirm('Delete this entry?')) return;

  entries = entries.filter(e => e.id !== editingId);
  cacheLocal();
  updateStats();
  renderCards();

  if (API_URL) {
    try { await apiPost({ action: 'delete', id: editingId }); } catch (e) { console.warn(e); }
  }

  closeModal();
  toast('Deleted');
}

// ─── CSV Export ───
function exportCSV() {
  if (!entries.length) { toast('No data to export'); return; }

  const headers = ['id','date_applied','company','role','job_url','platform','status','ctc_range','notes','last_updated','followed_up','followed_up_date'];
  const csvRows = [headers.join(',')];

  entries.forEach(e => {
    const row = headers.map(h => {
      let val = (e[h] ?? '').toString();
      // Escape quotes and wrap in quotes if contains comma/quote/newline
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        val = '"' + val.replace(/"/g, '""') + '"';
      }
      return val;
    });
    csvRows.push(row.join(','));
  });

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'job_tracker_' + new Date().toISOString().split('T')[0] + '.csv';
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV exported');
}

// ─── Helpers ───
function clearForm() {
  ['f-company','f-role','f-url','f-ctc','f-notes'].forEach(id =>
    document.getElementById(id).value = '');
  document.getElementById('f-platform').selectedIndex = 0;
  document.getElementById('f-status').selectedIndex   = 0;
  document.getElementById('f-date').valueAsDate = new Date();
}

function updateStats() {
  document.getElementById('stat-total').textContent  = entries.length;
  document.getElementById('stat-active').textContent = entries.filter(e =>
    !['Rejected','Ghosted','Withdrawn'].includes(e.status)).length;
  document.getElementById('stat-offers').textContent = entries.filter(e => e.status === 'Offer').length;
}

function cacheLocal() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(entries));
}

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s || '';
  return d.innerHTML;
}

function formatDate(d) {
  if (!d) return '';
  try {
    const date = new Date(d);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch { return d; }
}

function needsFollowup(entry) {
  if (!entry.date_applied) return false;
  if (['Rejected', 'Ghosted', 'Withdrawn', 'Offer'].includes(entry.status)) return false;
  if (entry.followed_up) return false;
  const applied = new Date(entry.date_applied);
  const now = new Date();
  const daysDiff = Math.floor((now - applied) / (1000 * 60 * 60 * 24));
  return daysDiff > 7;
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2200);
}
