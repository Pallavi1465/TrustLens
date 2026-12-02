import { useState, useEffect } from 'react';
import { analyzePolicy } from '../api.js';
import RiskGauge from './RiskGauge.jsx';
import Spinner from './Spinner.jsx';
import FormattedText from './FormattedText.jsx';
import { DocIcon, SparkIcon, CheckIcon, ShieldIcon } from './Icons.jsx';

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

export default function PolicyAnalyzer({ result, onResult, prefillUrl, aiEnabled, onAskAi }) {
  const [mode, setMode] = useState('url');
  const [url, setUrl] = useState(prefillUrl || '');
  const [text, setText] = useState('');
  const [useAi, setUseAi] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prefillUrl) {
      setMode('url');
      setUrl(prefillUrl);
    }
  }, [prefillUrl]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (mode === 'url' && !url.trim()) return setError('Please enter the privacy policy URL.');
    if (mode === 'text' && text.trim().length < 200) return setError('Please paste the full privacy policy text (at least 200 characters).');
    setLoading(true);
    try {
      const payload = mode === 'url' ? { url, useAi } : { text, useAi };
      onResult(await analyzePolicy(payload));
    } catch (err) {
      setError(err.message);
      if (mode === 'url' && /paste/i.test(err.message)) setMode('text');
    } finally {
      setLoading(false);
    }
  }

  const concerns = result ? [...result.concerns].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]) : [];
  const source = result?.sourceUrl ? new URL(result.sourceUrl).hostname : 'Pasted policy';

  return (
    <section className="view">
      <header className="view-header">
        <span className="eyebrow">Privacy Policy</span>
        <h1>Privacy Policy <span className="gradient-text">Analyzer</span></h1>
        <p>Understand what a website does with your data without reading thousands of words of legal text.</p>
      </header>

      <form className="card" onSubmit={submit}>
        <div className="tabs">
          <button type="button" className={`tab ${mode === 'url' ? 'active' : ''}`} onClick={() => setMode('url')}>Policy URL</button>
          <button type="button" className={`tab ${mode === 'text' ? 'active' : ''}`} onClick={() => setMode('text')}>Paste text</button>
        </div>
        {mode === 'url' ? (
          <div className="input-icon">
            <DocIcon />
            <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/privacy-policy" aria-label="Privacy policy URL" />
          </div>
        ) : (
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} placeholder="Paste the full privacy policy text here…" aria-label="Privacy policy text" />
        )}
        <div className="form-row">
          <label className={`checkbox ${aiEnabled ? '' : 'disabled'}`} title={aiEnabled ? '' : 'Add GEMINI_API_KEY in backend/.env to enable'}>
            <input type="checkbox" checked={useAi && aiEnabled} disabled={!aiEnabled} onChange={(e) => setUseAi(e.target.checked)} />
            Add AI summary {aiEnabled ? '' : '(AI key not configured)'}
          </label>
          <button className="btn btn-primary" type="submit" disabled={loading}><ShieldIcon width={16} height={16} />{loading ? 'Analyzing…' : 'Analyze Terms'}</button>
        </div>
      </form>

      {error && <div className="alert alert-error">{error}</div>}
      {loading && <div className="card"><Spinner text="Reading and analyzing the privacy policy…" /></div>}

      {!loading && !result && !error && (
        <div className="card empty-state">
          <DocIcon width={40} height={40} />
          <h3>No policy analyzed yet</h3>
          <p>Paste a privacy policy URL or its text. If a website blocks automated access, use “Paste text”.</p>
        </div>
      )}

      {!loading && result && (
        <div className="results">
          <div className="policy-layout">
            <div className="card analysis-panel">
              <div className="panel-head">
                <span className="panel-logo"><ShieldIcon width={18} height={18} /></span>
                <div>
                  <b>TrustLens Analysis</b>
                  <span className="muted small">Document risk assessment · {source}</span>
                </div>
                <span className={`badge badge-${result.overallConcern.toLowerCase()}`}>{result.overallConcern} concern</span>
              </div>
              <h3 className="panel-title">Key Risks Identified</h3>
              <div className="risk-cards">
                {concerns.length === 0 && <p className="muted">No major concerns detected by our checks.</p>}
                {concerns.map((c) => (
                  <div key={c.text} className={`risk-card sev-${c.severity}`}>
                    <div className="risk-card-head">
                      <b>{c.title || c.text}</b>
                      <span className={`sev-badge sev-${c.severity}`}>{c.severity}</span>
                    </div>
                    <p>{c.text}</p>
                    {c.clause && (
                      <div className="clause">
                        <span>Related clause</span>
                        <q>{c.clause}</q>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="panel-foot">
                <button className="btn btn-gradient" onClick={onAskAi}><SparkIcon width={16} height={16} />Ask AI about this policy</button>
              </div>
            </div>

            <div className="policy-side">
              <div className="card score-card">
                <RiskGauge score={result.concernScore} category={result.overallConcern} label="Concern" size={130} />
                <div className="score-info">
                  <h3 className="break">{source}</h3>
                  <p className="muted small">{result.wordCount.toLocaleString()} words · ~{result.readingTimeMinutes} min read</p>
                  <span className="source-tag">Rule-based analysis</span>
                </div>
              </div>
              <div className="card">
                <h3 className="card-title">Summary</h3>
                <p className="explanation">{result.summary}</p>
              </div>
              <div className="card">
                <h3 className="card-title">Information we found they collect</h3>
                {result.dataCollected.length ? (
                  <div className="chips">{result.dataCollected.map((d) => <span key={d} className="data-chip">{d}</span>)}</div>
                ) : <p className="muted">No specific data types detected.</p>}
              </div>
              <div className="card">
                <h3 className="card-title">Good practices</h3>
                {result.positives.length ? (
                  <ul className="positive-list">{result.positives.map((p) => <li key={p}><CheckIcon /><span>{p}</span></li>)}</ul>
                ) : <p className="muted">No positive practices detected.</p>}
              </div>
            </div>
          </div>

          {result.aiSummary && (
            <div className="card ai-card">
              <h3 className="card-title">AI summary <span className="source-tag ai">AI · {result.aiSummary.model || 'Gemini'}</span></h3>
              {result.aiSummary.text ? <FormattedText text={result.aiSummary.text} /> : <p className="muted">{result.aiSummary.error}</p>}
            </div>
          )}

          <div className="card">
            <h3 className="card-title">Key findings by topic</h3>
            <div className="sections">
              {result.sections.map((s) => (
                <details key={s.key} className="section-item" open={s.key === 'sharing'}>
                  <summary>
                    <span className={`status-dot ${s.found ? 'ok' : 'missing'}`} />
                    {s.title}
                    <span className="muted small">{s.found ? `${s.evidence.length} quote(s)` : 'Not mentioned'}</span>
                  </summary>
                  {s.found ? s.evidence.map((ev, i) => <blockquote key={i}>“{ev}”</blockquote>) : <p className="muted">The policy does not clearly discuss this topic.</p>}
                </details>
              ))}
            </div>
            <p className="disclaimer">Automated keyword-based analysis. Always read the original policy for important decisions.</p>
          </div>
        </div>
      )}
    </section>
  );
}
