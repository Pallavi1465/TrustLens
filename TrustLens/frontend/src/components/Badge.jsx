export default function Badge({ level, children }) {
  const cls = { Low: 'badge-low', Medium: 'badge-medium', High: 'badge-high' }[level] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{children || `${level} risk`}</span>;
}
