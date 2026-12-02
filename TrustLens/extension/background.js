// TrustLens background worker: automatic score badge + right-click "Check with TrustLens".
// Page addresses are sent only to your own TrustLens backend (config.js), never to third parties.
importScripts('config.js');

const COLORS = { Low: '#12a150', Medium: '#f59e0b', High: '#ef4444' };
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map(); // url -> { data, time }
const pending = new Map(); // url -> Promise

const isWebUrl = (url) => /^https?:\/\//i.test(url || '');

async function analyzeUrl(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.time < CACHE_MS) return hit.data;
  if (pending.has(url)) return pending.get(url);
  const job = (async () => {
    const res = await fetch(`${TRUSTLENS_CONFIG.API_URL}/api/analyze-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    cache.set(url, { data, time: Date.now() });
    chrome.storage.session.set({ ['result:' + url]: data });
    return data;
  })().finally(() => pending.delete(url));
  pending.set(url, job);
  return job;
}

async function autoCheckEnabled() {
  const { autoCheck = true } = await chrome.storage.local.get('autoCheck');
  return autoCheck;
}

async function updateBadge(tabId, url) {
  if (!isWebUrl(url) || !(await autoCheckEnabled())) {
    await chrome.action.setBadgeText({ tabId, text: '' });
    return;
  }
  await chrome.action.setBadgeText({ tabId, text: '…' });
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#8b5cf6' });
  try {
    const data = await analyzeUrl(url);
    await chrome.action.setBadgeText({ tabId, text: String(data.score) });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: COLORS[data.category] || '#6b7280' });
    await chrome.action.setTitle({ tabId, title: `TrustLens: ${data.score}/100 – ${data.category} risk` });
  } catch (err) {
    // Backend offline or site blocked: show a grey "!" instead of a score
    await chrome.action.setBadgeText({ tabId, text: '!' }).catch(() => {});
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#6b7280' }).catch(() => {});
    await chrome.action.setTitle({ tabId, title: `TrustLens: ${err.message}` }).catch(() => {});
  }
}

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete') updateBadge(tabId, tab.url).catch(() => {});
});
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab) updateBadge(tabId, tab.url).catch(() => {});
});

// Right-click menu: check a link (without opening it) or the current page in the dashboard
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'check-link', title: 'Check link with TrustLens', contexts: ['link'] });
    chrome.contextMenus.create({ id: 'check-page', title: 'Check this page with TrustLens', contexts: ['page'] });
  });
});

function handleMenuClick(info, tab) {
  const target = info.menuItemId === 'check-link' ? info.linkUrl : info.pageUrl || tab?.url;
  if (!isWebUrl(target)) return;
  chrome.tabs.create({ url: `${TRUSTLENS_CONFIG.DASHBOARD_URL}/?site=${encodeURIComponent(target)}` });
}
chrome.contextMenus.onClicked.addListener(handleMenuClick);

// Popup asks here so it can reuse the cached result
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'analyze') {
    analyzeUrl(msg.url).then((data) => sendResponse({ data }), (err) => sendResponse({ error: err.message }));
    return true;
  }
  if (msg?.type === 'refresh-badges') {
    chrome.tabs.query({}).then((tabs) => tabs.forEach((t) => updateBadge(t.id, t.url).catch(() => {})));
  }
  return false;
});
