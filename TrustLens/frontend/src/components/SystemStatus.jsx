import { useState } from 'react';
import { API_URL, getHealth, analyzeUrl, analyzePolicy, askAi, getHistory } from '../api.js';
import { PlayIcon, CheckIcon, XIcon, AlertIcon, ServerIcon, SparkIcon, DatabaseIcon, PuzzleIcon } from './Icons.jsx';

const SAMPLE_POLICY =
  'We collect your name, email address and device information when you create an account. We share data with service providers who help us run the service. ' +
  'We do not sell your personal information. You have the right to access and delete your data at any time by contacting our grievance officer. ' +
  'We retain account data for 30 days after you close your account. We use encryption to protect your data.';

// Live integration tests that call the real backend endpoints from the browser
const TESTS = [
  { name: 'Health check', endpoint: 'GET /api/health', expect: 'status ok', run: async () => { const h = await getHealth(); if (h.status !== 'ok') throw new Error('status not ok'); return `AI: ${h.ai.provider}, DB: ${h.database}`; } },
  { name: 'Website analysis', endpoint: 'POST /api/analyze-url', expect: 'score 0–100', run: async () => { const r = await analyzeUrl('https://example.com'); if (typeof r.score !== 'number') throw new Error('no score'); return `example.com → ${r.score}/100 (${r.category})`; } },
  { name: 'Phishing detection', endpoint: 'POST /api/analyze-url', expect: 'High risk', run: async () => { const r = await analyzeUrl('http://paypal.com.secure-login-verify.xyz/account/update'); if (r.category !== 'High') throw new Error(`got ${r.category}`); return `fake PayPal URL → ${r.score}/100 (High)`; } },
  { name: 'Input validation', endpoint: 'POST /api/analyze-url', expect: '400 error', run: async () => { try { await analyzeUrl('ftp://example.com'); } catch (e) { return `rejected: ${e.message}`; } throw new Error('invalid URL was accepted'); } },
  { name: 'SSRF protection', endpoint: 'POST /api/analyze-policy', expect: 'blocked', run: async () => { try { await analyzePolicy({ url: 'http://169.254.169.254/latest' }); } catch (e) { if (/private|internal/i.test(e.message)) return 'internal address blocked'; throw e; } throw new Error('internal address was fetched'); } },
  { name: 'Privacy policy analysis', endpoint: 'POST /api/analyze-policy', expect: 'concern level', run: async () => { const r = await analyzePolicy({ text: SAMPLE_POLICY }); return `${r.overallConcern} concern, ${r.positives.length} good practices`; } },
  { name: 'AI assistant', endpoint: 'POST /api/ask-ai', expect: 'labelled answer', run: async () => { const r = await askAi('Is HTTPS enough to trust a website?', null); if (!r.answer) throw new Error('empty answer'); return r.source === 'ai' ? `AI answer (${r.model})` : 'Rule-based answer (labelled, not AI)'; } },
  { name: 'History storage', endpoint: 'GET /api/history', expect: 'list', run: async () => { const r = await getHistory(5); return `${r.items.length} recent item(s) in ${r.storage}`; } },
];

export default function SystemStatus({ health, healthError }) {
  const [results, setResults] = useState([]);
  const [running, setRunning] = useState(false);

  async function runAll() {
    setRunning(true);
    setResults([]);
    for (const t of TESTS) {
      const start = performance.now();
      let row;
      try {
        const detail = await t.run();
        row = { name: t.name, ok: true, detail };
      } catch (err) {
        row = { name: t.name, ok: false, detail: err.message };
      }
      row.ms = Math.round(performance.now() - start);
      setResults((r) => [...r, row]);
    }
    setRunning(false);
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  const done = results.length === TESTS.length && !running;
  const rate = results.length ? Math.round((passed / results.length) * 100) : 0;
  const maxMs = Math.max(1, ...results.map((r) => r.ms));
  const overall = !done ? null : failed === 0 ? 'stable' : failed <= 2 ? 'minor' : 'critical';

  // Semi-circle gauge geometry
  const arc = Math.PI * 70;

  return (
    <section className="view">
      <header className="view-header row">
        <div>
          <h1>System & Integration Testing</h1>
          <p>Run live tests against the TrustLens backend at <code>{API_URL || window.location.origin}</code>.</p>
        </div>
        <button className="btn btn-primary" onClick={runAll} disabled={running}><PlayIcon width={16} height={16} />{running ? `Running ${results.length + 1}/${TESTS.length}…` : 'Run integration tests'}</button>
      </header>

      <div className="test-grid">
        <div className="card">
          <h3 className="card-title upper">Test results</h3>
          <div className="status-icons">
            <div className={`status-icon stable ${overall === 'stable' ? 'on' : ''}`}><span><CheckIcon width={34} height={34} /></span>Stable</div>
            <div className={`status-icon minor ${overall === 'minor' ? 'on' : ''}`}><span><AlertIcon width={28} height={28} /></span>Minor issues</div>
            <div className={`status-icon critical ${overall === 'critical' ? 'on' : ''}`}><span><XIcon width={30} height={30} /></span>Critical</div>
          </div>
          {!done && <p className="muted small center">{running ? 'Tests running…' : 'Click “Run integration tests” to start.'}</p>}
        </div>

        <div className="card center-card">
          <h3 className="card-title upper">Passed</h3>
          <div className="flip">
            {String(passed).padStart(2, '0').split('').map((d, i) => <span key={i}>{d}</span>)}
          </div>
          <div className="flip-caption">of {TESTS.length} tests</div>
        </div>

        <div className="card center-card">
          <h3 className="card-title upper">Pass rate</h3>
          <svg viewBox="0 0 160 95" width="190">
            <defs>
              <linearGradient id="passGrad" x1="0" x2="1"><stop offset="0%" stopColor="#8b5cf6" /><stop offset="100%" stopColor="#ec4899" /></linearGradient>
            </defs>
            <path d="M10 85 A70 70 0 0 1 150 85" fill="none" stroke="rgba(100,116,139,0.14)" strokeWidth="14" strokeLinecap="round" />
            <path d="M10 85 A70 70 0 0 1 150 85" fill="none" stroke="url(#passGrad)" strokeWidth="14" strokeLinecap="round" strokeDasharray={arc} strokeDashoffset={arc - (rate / 100) * arc} />
          </svg>
          <div className="gauge-big">{rate}%</div>
          <div className="flip-caption">tests passing</div>
        </div>

        <div className="card">
          <h3 className="card-title upper">Components</h3>
          <ul className="component-status">
            <li className={healthError ? 'bad' : 'ok'}><ServerIcon />Backend API<b>{healthError ? 'Offline' : health ? 'Online' : '…'}</b></li>
            <li className={health?.ai?.enabled ? 'ok' : 'warn'}><SparkIcon />AI engine<b>{health?.ai?.enabled ? health.ai.model : 'Rule-based'}</b></li>
            <li className={health?.database === 'connected' ? 'ok' : 'warn'}><DatabaseIcon />MongoDB<b>{health?.database === 'connected' ? 'Connected' : 'In-memory'}</b></li>
            <li className="ok"><PuzzleIcon />Extension API<b>CORS enabled</b></li>
          </ul>
        </div>
      </div>

      <div className="grid-2 grid-wide-left">
        <div className="card">
          <h3 className="card-title upper">Integration tests</h3>
          <table className="test-table">
            <thead><tr><th>Test</th><th>Endpoint</th><th>Expected</th><th>Result</th><th>Time</th></tr></thead>
            <tbody>
              {TESTS.map((t, i) => {
                const r = results[i];
                return (
                  <tr key={t.name}>
                    <td><b>{t.name}</b>{r && <div className="muted small">{r.detail}</div>}</td>
                    <td><code>{t.endpoint}</code></td>
                    <td className="muted">{t.expect}</td>
                    <td>{r ? <span className={`result-pill ${r.ok ? 'ok' : 'bad'}`}>{r.ok ? 'PASS' : 'FAIL'}</span> : running && i === results.length ? <span className="result-pill run">RUNNING</span> : <span className="muted">–</span>}</td>
                    <td className="muted">{r ? `${r.ms} ms` : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3 className="card-title upper">Response time</h3>
          {results.length === 0 ? <div className="chart-empty">Response times appear after running the tests.</div> : (
            <div className="hbar-list">
              {results.map((r) => (
                <div key={r.name} className="hbar-row">
                  <span>{r.name}</span>
                  <div className="hbar-track"><div className={`hbar ${r.ok ? '' : 'bad'}`} style={{ width: `${Math.max(4, (r.ms / maxMs) * 100)}%` }} /></div>
                  <b>{r.ms} ms</b>
                </div>
              ))}
            </div>
          )}
          <p className="disclaimer">Website analysis performs live network checks (HTTPS, certificate, headers), so it is slower than the other endpoints.</p>
        </div>
      </div>
    </section>
  );
}
