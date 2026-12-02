import { CheckIcon, AlertIcon, XIcon, InfoIcon } from './Icons.jsx';

const ICONS = { pass: CheckIcon, warn: AlertIcon, fail: XIcon, info: InfoIcon };

export default function IndicatorList({ indicators }) {
  const order = { fail: 0, warn: 1, info: 2, pass: 3 };
  const sorted = [...indicators].sort((a, b) => order[a.status] - order[b.status]);
  return (
    <ul className="indicator-list">
      {sorted.map((ind) => {
        const Icon = ICONS[ind.status];
        return (
          <li key={ind.id} className={`indicator indicator-${ind.status}`}>
            <span className="indicator-icon"><Icon /></span>
            <div className="indicator-body">
              <div className="indicator-head">
                <span className="indicator-label">{ind.label}</span>
                {ind.points > 0 && <span className="indicator-points">+{ind.points}</span>}
              </div>
              <p>{ind.detail}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
