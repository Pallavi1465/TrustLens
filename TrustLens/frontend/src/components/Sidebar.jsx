import { GridIcon, GlobeIcon, DocIcon, SparkIcon, ClockIcon, ActivityIcon } from './Icons.jsx';

const NAV = [
  { id: 'overview', label: 'Dashboard', icon: GridIcon },
  { id: 'scan', label: 'Website Scan', icon: GlobeIcon },
  { id: 'policy', label: 'Privacy Policy', icon: DocIcon },
  { id: 'assistant', label: 'AI Assistant', icon: SparkIcon },
  { id: 'history', label: 'History', icon: ClockIcon },
  { id: 'status', label: 'System & Testing', icon: ActivityIcon },
];

export default function Sidebar({ view, onChange }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <img src="/trustlens.svg" alt="" width="34" height="34" />
        <div>
          <div className="brand-name">TrustLens</div>
          <div className="brand-tag">Privacy & Intelligence</div>
        </div>
      </div>
      <div className="nav-caption">Menu</div>
      <nav>
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => onChange(id)}>
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className="sidebar-foot-title">Scan a website</div>
        <p>Check a link for phishing and security risks before you trust it.</p>
        <button className="btn btn-primary btn-block" onClick={() => onChange('scan')}>New scan →</button>
      </div>
    </aside>
  );
}
