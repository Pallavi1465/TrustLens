import { useState, useEffect, useRef } from 'react';
import { analyzeUrl } from '../api.js';
import RiskGauge from './RiskGauge.jsx';
import IndicatorList from './IndicatorList.jsx';
import Spinner from './Spinner.jsx';
import { GlobeIcon, SparkIcon, DocIcon, ShieldIcon, LockIcon, LinkIcon, LayersIcon, ActivityIcon, EyeIcon, GridIcon } from './Icons.jsx';

const EXAMPLES = ['https://www.wikipedia.org', 'http://paypal.com.secure-login-verify.xyz/account/update', 'http://192.168.0.10/login'];

// Indicators are grouped into "security components", each with its own 0-100 health score
const COMPONENTS = [
  { key: 'url', label: 'URL Structure', icon: LinkIcon, ids: ['format', 'length', 'at-symbol', 'embedded-url', 'port', 'keywords', 'shortener'] },
  { key: 'domain', label: 'Domain Trust', icon: GlobeIcon, ids: ['ip-host', 'subdomains', 'brand', 'punycode', 'hyphens', 'digits', 'tld'] },
  { key: 'ssl', label: 'SSL / TLS', icon: LockIcon, ids: ['https', 'certificate', 'downgrade'] },
  { key: 'conn', label: 'Connection', icon: ActivityIcon, ids: ['live', 'reachable', 'redirect'] },
  { key: 'headers', label: 'Security Headers', icon: LayersIcon, ids: ['headers'] },
  { key: 'privacy', label: 'Privacy', icon: EyeIcon, ids: ['privacy-link'] },
];

const POSTURE = { Low: 'Low Risk Posture', Medium: 'Moderate Risk Posture', High: 'High Risk Posture' };

function componentScore(indicators) {
  const scored = indicators.filter((i) => i.status !== 'info');
  if (!scored.length) return null;
  const value = { pass: 100, warn: 50, fail: 0 };
  return Math.round(scored.reduce((s, i) => s + value[i.status], 0) / scored.length);
}

function rating(score) {
  if (score === null) return { text: 'Not checked', cls: 'na' };
  if (score >= 90) return { text: 'Excellent', cls: 'excellent' };
  if (score >= 70) return { text: 'Good', cls: 'good' };
  if (score >= 40) return { text: 'Fair', cls: 'fair' };
  return { text: 'Poor', cls: 'poor' };
}

export default function UrlAnalyzer({ result, onResult, initialUrl, onAnalyzePolicy, onAskAi }) {
  const [url, setUrl] = useState(initialUrl || result?.url || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const autoRan = useRef(false);

  async function run(target = url) {
    if (!target.trim()) {
      setError('Please enter a website URL.');
      return;
    }
    setLoading(true);
    setError('');
    setTab('all');
    try {
      onResult(await analyzeUrl(target));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // When opened from the Chrome extension (?site=...), analyze automatically once
  useEffect(() => {
    if (initialUrl && !autoRan.current) {
      autoRan.current = true;
      run(initialUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  const components = result
    ? COMPONENTS.map((c) => {
        const inds = result.indicators.filter((i) => c.ids.includes(i.id));
        return { ...c, indicators: inds, score: componentScore(inds) };
      })
    : [];
  const issues = result ? result.indicators.filter((i) => i.points > 0).length : 0;
  const critical = result ? result.indicators.filter((i) => i.status === 'fail').length : 0;
  const shown = tab === 'all' ? result?.indicators || [] : components.find((c) => c.key === tab)?.indicators || [];

  return (
    <section className="view">
      <header className="view-header">
        <h1>Website Risk Analysis</h1>
        <p>Check a website for common security and phishing risk indicators before you trust it.</p>
      </header>

      <form className="card monitor-card" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <div className="monitor-label"><GlobeIcon /> Website:</div>
        <div className="input-icon">
          <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Enter a website URL, e.g. https://example.com" aria-label="Website URL" />
        </div>
        <button className="btn btn-primary" type="submit" disabled={loading}>
          <ShieldIcon width={16} height={16} />{loading ? 'Analyzing…' : 'Analyze Website'}
        </button>
        <div className="examples">
          Try:
          {EXAMPLES.map((ex) => (
            <button type="button" key={ex} className="chip" onClick={() => { setUrl(ex); run(ex); }} disabled={loading}>
              {ex.replace(/^https?:\/\//, '').slice(0, 32)}
            </button>
          ))}
        </div>
      </form>

      {error && <div className="alert alert-error">{error}</div>}
      {loading && <div className="card"><Spinner text="Checking URL structure, HTTPS, certificate and security headers…" /></div>}

      {!loading && !result && !error && (
        <div className="card empty-state">
          <ShieldIcon width={40} height={40} />
          <h3>No website analyzed yet</h3>
          <p>Enter a URL above to get a risk score, security components and safety suggestions.</p>
        </div>
      )}

      {!loading && result && (
        <div className="results">
          <div className="card tabbed-card">
            <div className="component-tabs">
              <button className={`ctab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}><GridIcon width={15} height={15} />Risk Score</button>
              {COMPONENTS.map(({ key, label, icon: Icon }) => (
                <button key={key} className={`ctab ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}><Icon width={15} height={15} />{label}</button>
              ))}
            </div>

            <div className="score-head">
              <div>
                <h2>Website Risk Score</h2>
                <p className="muted small">Domain: <b className="accent-text break">{result.hostname}</b> | Analyzed: {new Date(result.analyzedAt || Date.now()).toLocaleString()}</p>
              </div>
              <div className="actions no-margin">
                <button className="btn btn-gradient" onClick={onAskAi}><SparkIcon width={16} height={16} />Ask AI about this result</button>
              </div>
            </div>

            <div className="score-panel">
              <RiskGauge score={result.score} category={result.category} label="Risk score" />
              <div className="score-body">
                <span className={`posture posture-${result.category.toLowerCase()}`}><span className="dot" />{POSTURE[result.category]}</span>
                <p className="explanation">{result.explanation}</p>
                <div className="stat-tiles">
                  <div><b>{result.indicators.length}</b><span>Checks run</span></div>
                  <div><b className={issues ? 'warn' : 'ok'}>{issues}</b><span>Issues</span></div>
                  <div><b className={critical ? 'bad' : 'ok'}>{critical}</b><span>Critical</span></div>
                </div>
              </div>
            </div>
          </div>

          <h2 className="section-title">Security Components</h2>
          <div className="component-grid">
            {components.map(({ key, label, icon: Icon, score }) => {
              const r = rating(score);
              return (
                <button key={key} className={`card component-card ${tab === key ? 'selected' : ''}`} onClick={() => setTab(key)}>
                  <div className="component-top">
                    <span className={`component-icon ${r.cls}`}><Icon width={22} height={22} /></span>
                    <span className="component-name">{label}</span>
                    <span className="component-score">{score ?? '–'}</span>
                  </div>
                  <div className="progress"><div className={`progress-bar ${r.cls}`} style={{ width: `${score ?? 0}%` }} /></div>
                  <span className={`rating ${r.cls}`}>{r.text}</span>
                </button>
              );
            })}
          </div>

          <div className="grid-2 grid-wide-left">
            <div className="card">
              <div className="card-head">
                <h3 className="card-title">{tab === 'all' ? 'All security findings' : `${COMPONENTS.find((c) => c.key === tab).label} findings`}</h3>
                {tab !== 'all' && <button className="btn btn-ghost btn-sm" onClick={() => setTab('all')}>Show all</button>}
              </div>
              {shown.length ? <IndicatorList indicators={shown} /> : <p className="muted">This component was not checked (the site could not be reached).</p>}
            </div>
            <div className="card">
              <h3 className="card-title">Suggestions for you</h3>
              <ul className="tips">
                {result.suggestions.map((s) => <li key={s}>{s}</li>)}
              </ul>
              {result.live?.privacyPolicyUrl && (
                <button className="btn btn-secondary btn-block mt" onClick={() => onAnalyzePolicy(result.live.privacyPolicyUrl)}>
                  <DocIcon /> Analyze its privacy policy
                </button>
              )}
              {result.live?.finalUrl && (
                <div className="meta">
                  <div><span>Final URL</span><code className="break">{result.live.finalUrl}</code></div>
                  <div><span>HTTP status</span><code>{result.live.statusCode}</code></div>
                </div>
              )}
              <p className="disclaimer">{result.disclaimer}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
