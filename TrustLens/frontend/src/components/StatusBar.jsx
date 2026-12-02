export default function StatusBar({ health, error }) {
  if (error) {
    return (
      <div className="status-bar">
        <span className="pill pill-bad"><span className="dot" />API offline</span>
      </div>
    );
  }
  if (!health) return <div className="status-bar"><span className="pill"><span className="dot" />Connecting…</span></div>;
  const db = health.database;
  return (
    <div className="status-bar">
      <span className="pill pill-ok"><span className="dot" />API online</span>
      <span className={`pill ${health.ai.enabled ? 'pill-ok' : 'pill-warn'}`}>
        <span className="dot" />
        {health.ai.enabled ? `AI: ${health.ai.provider}` : 'AI: rule-based mode'}
      </span>
      <span className={`pill ${db === 'connected' ? 'pill-ok' : 'pill-warn'}`}>
        <span className="dot" />
        {db === 'connected' ? 'MongoDB connected' : 'History: in-memory'}
      </span>
    </div>
  );
}
