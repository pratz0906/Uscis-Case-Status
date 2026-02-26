// ─── DOM Elements ───────────────────────────────────────────────────────────
const checkForm = document.getElementById('checkForm');
const receiptInput = document.getElementById('receiptInput');
const checkBtn = document.getElementById('checkBtn');
const captchaNotice = document.getElementById('captchaNotice');
const errorCard = document.getElementById('errorCard');
const errorText = document.getElementById('errorText');
const resultCard = document.getElementById('resultCard');
const caseList = document.getElementById('caseList');
const caseCount = document.getElementById('caseCount');
const emptyState = document.getElementById('emptyState');
const historyListEl = document.getElementById('historyList');
const historyEmptyState = document.getElementById('historyEmptyState');

// ─── State ──────────────────────────────────────────────────────────────────
let isChecking = false;
let allCases = [];

// ─── Tab Switching ──────────────────────────────────────────────────────────
function switchTab(tab) {
  const tabCases = document.getElementById('tabCases');
  const tabHistory = document.getElementById('tabHistory');

  if (tab === 'cases') {
    tabCases.classList.add('active');
    tabHistory.classList.remove('active');
    caseList.style.display = '';
    historyListEl.style.display = 'none';
    caseCount.textContent = `${allCases.length} case${allCases.length !== 1 ? 's' : ''}`;
  } else {
    tabCases.classList.remove('active');
    tabHistory.classList.add('active');
    caseList.style.display = 'none';
    historyListEl.style.display = '';
    renderGlobalHistory();
  }
}
// Make switchTab global for onclick
window.switchTab = switchTab;

// ─── Render Global History ──────────────────────────────────────────────────
function renderGlobalHistory() {
  // Collect all history entries from all cases
  const allEntries = [];
  allCases.forEach((c) => {
    if (c.history && c.history.length > 0) {
      c.history.forEach((entry) => {
        allEntries.push({
          receiptNumber: c.receiptNumber,
          ...entry,
        });
      });
    }
  });

  // Sort newest first
  allEntries.sort((a, b) => new Date(b.checkedAt) - new Date(a.checkedAt));

  // Remove old entries (keep empty state)
  historyListEl.querySelectorAll('.history-feed-item').forEach((el) => el.remove());
  caseCount.textContent = `${allEntries.length} search${allEntries.length !== 1 ? 'es' : ''}`;

  if (allEntries.length === 0) {
    historyEmptyState.style.display = 'block';
    return;
  }
  historyEmptyState.style.display = 'none';

  allEntries.forEach((entry) => {
    const div = document.createElement('div');
    div.className = 'case-item history-feed-item';
    div.innerHTML = `
      <div class="receipt">${entry.receiptNumber}</div>
      <div class="status-badge ${getStatusClass(entry.status)}">${truncate(entry.status, 40)}</div>
      <div class="last-checked">Case date: ${entry.date || 'N/A'}</div>
      <div class="last-checked">Checked: ${formatDate(entry.checkedAt)}</div>
    `;
    div.addEventListener('click', () => {
      receiptInput.value = entry.receiptNumber;
      receiptInput.focus();
      // Find the full case data and show it
      const fullCase = allCases.find((c) => c.receiptNumber === entry.receiptNumber);
      if (fullCase) showResult(fullCase);
    });
    historyListEl.appendChild(div);
  });
}

// ─── Init ───────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', loadSavedCases);

// ─── Form Submit ────────────────────────────────────────────────────────────
checkForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (isChecking) return;

  const receipt = receiptInput.value.trim().toUpperCase();
  if (!receipt) {
    showError('Please enter a receipt number.');
    return;
  }
  if (!/^[A-Z]{3}\d{10}$/.test(receipt)) {
    showError('Invalid format. Expected 3 letters + 10 digits (e.g. IOE0933380072).');
    return;
  }

  await checkStatus(receipt);
});

// ─── Auto-format input ─────────────────────────────────────────────────────
receiptInput.addEventListener('input', () => {
  receiptInput.value = receiptInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

// ─── Check Status ───────────────────────────────────────────────────────────
async function checkStatus(receipt) {
  isChecking = true;
  hideError();
  hideResult();
  setLoading(true);

  // Show CAPTCHA notice after a short delay
  setTimeout(() => {
    if (isChecking) captchaNotice.classList.add('visible');
  }, 2000);

  try {
    const res = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receiptNumber: receipt }),
    });

    const data = await res.json();

    if (!res.ok) {
      showError(data.error || 'Something went wrong.');
      return;
    }

    showResult(data);
    await loadSavedCases();
  } catch (err) {
    showError('Network error. Make sure the server is running.');
  } finally {
    isChecking = false;
    setLoading(false);
    captchaNotice.classList.remove('visible');
  }
}

// ─── Load Saved Cases ───────────────────────────────────────────────────────
async function loadSavedCases() {
  try {
    const res = await fetch('/api/cases');
    const cases = await res.json();
    allCases = cases;
    renderCases(cases);
  } catch {
    // Silently fail
  }
}

// ─── Render Cases ───────────────────────────────────────────────────────────
function renderCases(cases) {
  // Remove existing case items (keep empty state)
  caseList.querySelectorAll('.case-item').forEach((el) => el.remove());
  caseCount.textContent = `${cases.length} case${cases.length !== 1 ? 's' : ''}`;

  if (cases.length === 0) {
    emptyState.style.display = 'block';
    return;
  }

  emptyState.style.display = 'none';

  cases.forEach((c) => {
    const div = document.createElement('div');
    div.className = 'case-item';
    div.innerHTML = `
      <div class="receipt">${c.receiptNumber}</div>
      <div class="status-badge ${getStatusClass(c.status)}">${truncate(c.status, 40)}</div>
      <div class="last-checked">${formatDate(c.lastChecked)}</div>
      <button class="delete-btn" title="Remove saved case" onclick="event.stopPropagation(); deleteCase('${c.id}')">✕</button>
    `;
    div.addEventListener('click', () => {
      receiptInput.value = c.receiptNumber;
      receiptInput.focus();
      // Optionally show the last result
      showResult(c);
    });
    caseList.appendChild(div);
  });
}

// ─── Delete Case ────────────────────────────────────────────────────────────
async function deleteCase(id) {
  try {
    await fetch(`/api/cases/${id}`, { method: 'DELETE' });
    await loadSavedCases();
  } catch {
    // Silently fail
  }
}

// ─── Show Result ────────────────────────────────────────────────────────────
function showResult(data) {
  document.getElementById('resultReceipt').textContent = data.receiptNumber;
  document.getElementById('statusText').textContent = data.status;
  document.getElementById('resultDate').textContent = data.date || 'N/A';
  document.getElementById('resultLastChecked').textContent = formatDate(data.lastChecked);
  document.getElementById('resultDescription').textContent = data.description || 'No details available.';

  const dot = document.getElementById('statusDot');
  dot.className = 'dot ' + getStatusClass(data.status);

  // Render history timeline
  const historySection = document.getElementById('historySection');
  const historyTimeline = document.getElementById('historyTimeline');
  historyTimeline.innerHTML = '';

  if (data.history && data.history.length > 0) {
    historySection.style.display = 'block';
    // Show newest first
    const sortedHistory = [...data.history].reverse();
    sortedHistory.forEach((entry) => {
      const div = document.createElement('div');
      div.className = 'history-entry ' + getStatusClass(entry.status);
      div.innerHTML = `
        <div class="entry-date">Checked: ${formatDate(entry.checkedAt)}</div>
        <div class="entry-status">${entry.status}</div>
        <div class="entry-case-date">Case date: ${entry.date || 'N/A'}</div>
      `;
      historyTimeline.appendChild(div);
    });
  } else {
    historySection.style.display = 'none';
  }

  resultCard.classList.add('visible');
  resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function hideResult() {
  resultCard.classList.remove('visible');
}

// ─── Error ──────────────────────────────────────────────────────────────────
function showError(msg) {
  errorText.textContent = msg;
  errorCard.classList.add('visible');
}

function hideError() {
  errorCard.classList.remove('visible');
}

// ─── Loading ────────────────────────────────────────────────────────────────
function setLoading(on) {
  checkBtn.disabled = on;
  if (on) {
    checkBtn.classList.add('loading');
    checkBtn.querySelector('.btn-text').textContent = 'Checking...';
  } else {
    checkBtn.classList.remove('loading');
    checkBtn.querySelector('.btn-text').textContent = 'Check Status';
  }
}

// ─── Helpers ────────────────────────────────────────────────────────────────
function getStatusClass(status) {
  if (!status) return 'other';
  const s = status.toLowerCase();
  if (s.includes('approved') || s.includes('delivered') || s.includes('mailed') || s.includes('produced'))
    return 'approved';
  if (s.includes('denied') || s.includes('rejected'))
    return 'denied';
  if (s.includes('processing') || s.includes('processed') || s.includes('received') || s.includes('review'))
    return 'processing';
  return 'other';
}

function truncate(str, len) {
  if (!str) return '';
  return str.length > len ? str.slice(0, len) + '...' : str;
}

function formatDate(iso) {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
