// TrustLens popup: reads the active tab URL (activeTab permission) and asks the backend for a risk score.
const urlEl = document.getElementById('current-url');
const analyzeBtn = document.getElementById('analyze-btn');
const statusEl = document.getElementById('status');
const resultEl = document.getElementById('result');
const scoreEl = document.getElementById('score');
const categoryEl = document.getElementById('category');
const issuesEl = document.getElementById('issues');
const dashboardBtn = document.getElementById('open-dashboard');

let currentUrl = null;

function showStatus(message, type = 'info') {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
}

function hideStatus() {
  statusEl.className = 'status hidden';
}

async function loadActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url || '';
  if (/^https?:\/\//i.test(url)) {
    currentUrl = url;
    urlEl.textContent = url;
    analyzeBtn.disabled = false;
  } else {
    urlEl.textContent = url || 'No URL available';
    showStatus('TrustLens can only analyze http:// and https:// web pages.', 'error');
  }
}

const LABELS = { Low: "LOW RISK", Medium: "MEDIUM RISK", High: "HIGH RISK" };

// Short one-line summary for each check, e.g. "SSL certificate valid" or "Headers missing: HSTS"
function shortText(ind) {
  if (ind.id === "headers" && ind.status !== "pass") {
    const missing = (ind.detail.split("Missing: ")[1] || "").replace(/ \([^)]*\)/g, "").replace(/\.$/, "");
    return "Headers missing: " + missing;
  }
  if (ind.status === "pass") return ind.label + " \u2713";
  return ind.label;
}

function renderResult(data) {
  const level = data.category.toLowerCase();
  scoreEl.textContent = data.score;
  scoreEl.className = "score mono " + level;
  categoryEl.textContent = LABELS[data.category] || data.category;
  categoryEl.className = "category mono " + level;
  document.getElementById("result-icon").className = "result-icon " + level;
  const ring = document.getElementById("score-ring");
  ring.className = "ring " + level;
  ring.style.setProperty("--p", data.score);
  issuesEl.innerHTML = "";
  const order = { fail: 0, warn: 1, info: 2, pass: 3 };
  const checks = [...data.indicators].sort((a, b) => order[a.status] - order[b.status]);
  checks.forEach((ind) => {
    const li = document.createElement("li");
    li.className = ind.status;
    li.textContent = shortText(ind); // textContent avoids injecting HTML
    li.title = ind.detail;
    issuesEl.appendChild(li);
  });
  resultEl.classList.remove("hidden");
}

async function analyze() {
  if (!currentUrl) return;
  analyzeBtn.disabled = true;
  analyzeBtn.textContent = 'Analyzing…';
  resultEl.classList.add('hidden');
  showStatus('Checking this website…', 'info');
  try {
    // The background worker calls the backend and caches the result (shared with the badge)
    const res = await chrome.runtime.sendMessage({ type: 'analyze', url: currentUrl });
    if (res?.error) throw new Error(res.error);
    hideStatus();
    renderResult(res.data);
  } catch (err) {
    const offline = /fetch|network/i.test(err.message);
    showStatus(offline ? 'Cannot reach the TrustLens server. Is the backend running on ' + TRUSTLENS_CONFIG.API_URL + '?' : err.message, 'error');
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = 'Analyze Website';
  }
}

// Show the badge's result immediately if this page was already checked
async function showCachedResult() {
  if (!currentUrl) return;
  const key = 'result:' + currentUrl;
  const stored = await chrome.storage.session.get(key);
  if (stored[key]) renderResult(stored[key]);
}

const autoCheckEl = document.getElementById('auto-check');
chrome.storage.local.get('autoCheck').then(({ autoCheck = true }) => { autoCheckEl.checked = autoCheck; });
autoCheckEl.addEventListener('change', async () => {
  await chrome.storage.local.set({ autoCheck: autoCheckEl.checked });
  chrome.runtime.sendMessage({ type: 'refresh-badges' });
});

analyzeBtn.addEventListener('click', analyze);
dashboardBtn.addEventListener('click', () => {
  const target = currentUrl
    ? `${TRUSTLENS_CONFIG.DASHBOARD_URL}/?site=${encodeURIComponent(currentUrl)}`
    : TRUSTLENS_CONFIG.DASHBOARD_URL;
  chrome.tabs.create({ url: target });
});

loadActiveTab().then(showCachedResult);
