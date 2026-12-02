import { useEffect, useState } from 'react';
import { getHistory } from '../api.js';
import Badge from './Badge.jsx';
import Spinner from './Spinner.jsx';
import { GlobeIcon, DocIcon, AlertIcon, ActivityIcon, ServerIcon, SparkIcon, DatabaseIcon, CheckIcon, XIcon } from './Icons.jsx';

const LEVEL_COLORS = { Low: '#12a150', Medium: '#f59e0b', High: '#ef4444' };

function shortName(input) {
  try {
    return new URL(input).hostname.replace(/^www\./, '');
  } catch {
    return 'Pasted policy';
  }
}

function RingChart({ low, medium, high, total }) {
  // Three concentric rings, one per risk level (inspired by multi-ring visitor charts)
  const rings = [
    { r: 58, value: high, color: '#ef4444' },
    { r: 46, value: medium, color: '#f59e0b' },
    { r: 34, value: low, color: '#12a150' },
  ];
  return (
    <div className="ring-chart">
      <svg viewBox="0 0 140 140" width="190" height="190">
        {rings.map(({ r, value, color }) => {
          const c = 2 * Math.PI * r;
          const pct = total ? value / total : 0;
          return (
            <g key={r}>
              <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(100,116,139,0.12)" strokeWidth="7" />
              <circle cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - pct * c} transform="rotate(-90 70 70)" />
            </g>
          );
        })}
      </svg>
      <div className="ring-center"><b>{total}</b><span>analyses</span></div>
    </div>
  );
}

export default function Overview({ health, healthError, refreshKey, onQuickScan, onOpenUrl, onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [quickUrl, setQuickUrl] = useState('');

  useEffect(() => {
    getHistory(50).then(setData).catch((err) => setError(err.message));
  }, [refreshKey]);

  const items = data?.items || [];
  const urls = items.filter((i) => i.type === 'url');
  const policies = items.filter((i) => i.type === 'policy');
  const count = (lvl) => items.filter((i) => i.category === lvl).length;
  const avg = urls.length ? Math.round(urls.reduce((s, i) => s + i.score, 0) / urls.length) : 0;
  const bars = items.slice(0, 12).reverse();

  const kpis = [
    { label: 'Total analyses', value: items.length, icon: ActivityIcon, note: data ? (data.storage === 'mongodb' ? 'MongoDB' : 'In-memory') : '' },
    { label: 'Websites scanned', value: urls.length, icon: GlobeIcon, note: urls.length ? `avg score ${avg}` : 'no scans yet' },
    { label: 'Policies analyzed', value: policies.length, icon: DocIcon, note: 'privacy' },
    { label: 'High-risk findings', value: count('High'), icon: AlertIcon, note: items.length ? `${Math.round((count('High') / items.length) * 100)}%` : '0%', bad: count('High') > 0 },
  ];

  const systems = [
    { label: 'Backend API', icon: ServerIcon, state: healthError ? 'bad' : health ? 'ok' : 'warn', text: healthError ? 'Offline' : health ? 'Online' : 'Checking' },
    { label: 'AI engine', icon: SparkIcon, state: health?.ai?.enabled ? 'ok' : 'warn', text: health?.ai?.enabled ? 'Gemini' : 'Rule-based' },
    { label: 'Database', icon: DatabaseIcon, state: health?.database === 'connected' ? 'ok' : 'warn', text: health?.database === 'connected' ? 'MongoDB' : 'In-memory' },
  ];

  return (
    <section className="view">
      <header className="view-header row">
        <div>
          <h1>Dashboard</h1>
          <p>Your website trust and privacy overview.</p>
        </div>
        <form className="quick-scan" onSubmit={(e) => { e.preventDefault(); if (quickUrl.trim()) onQuickScan(quickUrl.trim()); }}>
          <GlobeIcon />
          <input value={quickUrl} onChange={(e) => setQuickUrl(e.target.value)} placeholder="Quick scan a URL…" aria-label="Quick scan URL" />
          <button className="btn btn-primary btn-sm" type="submit" disabled={!quickUrl.trim()}>Scan</button>
        </form>
      </header>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid">
        {kpis.map(({ label, value, icon: Icon, note, bad }) => (
          <div key={label} className="card kpi">
            <div className="kpi-label"><Icon />{label}</div>
            <div className="kpi-value">
              {data ? value : '–'}
              {note && <span className={`kpi-pill ${bad ? 'bad' : ''}`}>{note}</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="grid-dash">
        <div className="card">
          <div className="card-head"><h3 className="card-title">Risk distribution</h3></div>
          {!data ? <Spinner text="Loading…" /> : (
            <>
              <RingChart low={count('Low')} medium={count('Medium')} high={count('High')} total={items.length} />
              <ul className="legend">
                {['Low', 'Medium', 'High'].map((lvl) => (
                  <li key={lvl}>
                    <span className="legend-dot" style={{ background: LEVEL_COLORS[lvl] }} />
                    {lvl} risk
                    <b>{items.length ? Math.round((count(lvl) / items.length) * 100) : 0}%</b>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h3 className="card-title">Recent risk scores</h3>
              <p className="muted small">Last {bars.length || 0} analyses · 0 = low risk, 100 = high risk</p>
            </div>
            <div className="legend inline">
              {['Low', 'Medium', 'High'].map((lvl) => <span key={lvl}><span className="legend-dot" style={{ background: LEVEL_COLORS[lvl] }} />{lvl}</span>)}
            </div>
          </div>
          {bars.length === 0 ? (
            <div className="chart-empty">Run a few scans to see your score chart.</div>
          ) : (
            <div className="bar-chart">
              <div className="bar-axis">{[100, 75, 50, 25, 0].map((v) => <span key={v}>{v}</span>)}</div>
              <div className="bar-area">
                {bars.map((b) => (
                  <div key={b._id} className="bar-col" title={`${b.input} · ${b.score}/100 (${b.category})`}>
                    <div className="bar-track">
                      <div className="bar" style={{ height: `${Math.max(b.score, 3)}%`, background: `linear-gradient(180deg, ${LEVEL_COLORS[b.category]}, rgba(139,92,246,0.35))` }}>
                        <span className="bar-value">{b.score}</span>
                      </div>
                    </div>
                    <span className="bar-label">{shortName(b.input).slice(0, 10)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid-dash-bottom">
        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Recent activity</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('history')}>View all</button>
          </div>
          {data && items.length === 0 && <p className="muted">No analyses yet. Start with a website scan.</p>}
          <ul className="activity-list">
            {items.slice(0, 5).map((item) => (
              <li key={item._id}>
                <span className="history-icon">{item.type === 'url' ? <GlobeIcon /> : <DocIcon />}</span>
                <div className="history-main">
                  {item.type === 'url' ? (
                    <button className="link break" onClick={() => onOpenUrl(item.input)}>{shortName(item.input)}</button>
                  ) : <span>{shortName(item.input)}</span>}
                  <span className="muted small">{item.type === 'url' ? 'Website scan' : 'Privacy policy'} · {new Date(item.createdAt).toLocaleString()}</span>
                </div>
                <span className="history-score">{item.score}</span>
                <Badge level={item.category}>{item.category}</Badge>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">System status</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('status')}>Run tests</button>
          </div>
          <div className="system-grid">
            {systems.map(({ label, icon: Icon, state, text }) => (
              <div key={label} className={`system-item ${state}`}>
                <div className="system-circle">{state === 'ok' ? <CheckIcon width={28} height={28} /> : state === 'bad' ? <XIcon width={28} height={28} /> : <Icon width={26} height={26} />}</div>
                <b>{label}</b>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
