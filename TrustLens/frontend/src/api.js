// All calls to the TrustLens backend live here. API keys are never used in the frontend.
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5050';

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch {
    throw new Error('Cannot reach the TrustLens server. Make sure the backend is running on ' + API_URL);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (HTTP ${res.status})`);
  return data;
}

export const getHealth = () => request('/api/health');
export const analyzeUrl = (url) => request('/api/analyze-url', { method: 'POST', body: JSON.stringify({ url }) });
export const analyzePolicy = (payload) => request('/api/analyze-policy', { method: 'POST', body: JSON.stringify(payload) });
export const askAi = (question, context) => request('/api/ask-ai', { method: 'POST', body: JSON.stringify({ question, context }) });
export const getHistory = (limit = 15) => request(`/api/history?limit=${limit}`);
export const clearHistory = () => request('/api/history', { method: 'DELETE' });
