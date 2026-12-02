import { useId } from 'react';

// Circular score gauge drawn with SVG (gradient ring, number coloured by risk level)
const COLORS = { Low: '#12a150', Medium: '#f59e0b', High: '#ef4444' };

export default function RiskGauge({ score, category, label = 'Risk score', size = 160 }) {
  const id = useId().replace(/:/g, '');
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(score, 1) / 100) * circumference;

  return (
    <div className="gauge" style={{ width: size, height: size }}>
      <svg viewBox="0 0 128 128" width={size} height={size}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a78bfa" />
            <stop offset="55%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#6d5cf6" />
          </linearGradient>
        </defs>
        <circle cx="64" cy="64" r={radius} className="gauge-track" />
        <circle cx="64" cy="64" r={radius} className="gauge-value" stroke={`url(#g${id})`} strokeDasharray={circumference} strokeDashoffset={offset} />
      </svg>
      <div className="gauge-center">
        <span className="gauge-score" style={{ color: COLORS[category] || '#1f2430' }}>{score}</span>
        <span className="gauge-label">{label}</span>
      </div>
    </div>
  );
}
