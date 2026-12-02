import { useEffect, useState, useCallback } from 'react';
import { getHistory, clearHistory } from '../api.js';
import Badge from './Badge.jsx';
import Spinner from './Spinner.jsx';
import { GlobeIcon, DocIcon } from './Icons.jsx';

export default function HistoryPanel({ compact = false, refreshKey, onOpenUrl }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setData(await getHistory(compact ? 5 : 30));
    } catch (err) {
      setError(err.message);
    }
  }, [compact]);

  useEffect(() => { load(); }, [load, refreshKey]);

  async function handleClear() {
    if (!window.confirm('Clear all analysis history?')) return;
    try {
      await clearHistory();
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const list = (
    <>
      {error && <div className="alert alert-error">{error}</div>}
      {!data && !error && <Spinner text="Loading history…" />}
      {data && data.items.length === 0 && <p className="muted">No analyses yet. Your scans will appear here.</p>}
      {data && data.items.length > 0 && (
        <ul className="history-list">
          {data.items.map((item) => (
            <li key={item._id}>
              <span className="history-icon">{item.type === 'url' ? <GlobeIcon /> : <DocIcon />}</span>
              <div className="history-main">
                {item.type === 'url' && onOpenUrl ? (
                  <button className="link break" onClick={() => onOpenUrl(item.input)}>{item.input}</button>
                ) : (
                  <span className="break">{item.input}</span>
                )}
                <span className="muted small">{item.type === 'url' ? 'Website scan' : 'Privacy policy'} · {new Date(item.createdAt).toLocaleString()}</span>
              </div>
              <span className="history-score">{item.score}</span>
              <Badge level={item.category}>{item.category}</Badge>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  if (compact) return list;

  return (
    <section className="view">
      <header className="view-header">
        <h1>Analysis History</h1>
        <p>
          Recent website scans and policy analyses
          {data && ` · stored in ${data.storage === 'mongodb' ? 'MongoDB Atlas' : 'server memory (configure MongoDB to keep history permanently)'}`}.
        </p>
      </header>
      <div className="card">
        <div className="card-head">
          <h3 className="card-title">Recent analyses</h3>
          <div className="actions">
            <button className="btn btn-ghost" onClick={load}>Refresh</button>
            <button className="btn btn-ghost danger" onClick={handleClear} disabled={!data?.items.length}>Clear</button>
          </div>
        </div>
        {list}
      </div>
    </section>
  );
}
