import { useId } from 'react';
import { formatDate, slotLabel, STATUS } from '../lib/slots';
import './GlucoseFlow.css';

const CELLS = [[25, 55, -20], [79, 30, 25], [128, 63, -12], [181, 48, 20], [234, 30, -25], [278, 66, 10]];

function Vessel({ count, maskId, paintId }) {
  return (
    <svg className="glucose-vessel" viewBox="0 0 320 96" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={maskId}><rect x="2" y="10" width="316" height="76" rx="38" /></clipPath>
        <linearGradient id={paintId} x2="0%" y2="100%">
          <stop stopColor="#7d2e4d" />
          <stop offset="0.52" stopColor="#3b1935" />
          <stop offset="1" stopColor="#68243e" />
        </linearGradient>
      </defs>
      <rect x="2" y="10" width="316" height="76" rx="38" fill={`url(#${paintId})`} />
      <g clipPath={`url(#${maskId})`}>
        <g className="glucose-current">
          {[0, 320].map((shift) => (
            <g key={shift} transform={`translate(${shift}, 0)`}>
              {CELLS.map(([x, y, tilt]) => (
                <g key={x} transform={`translate(${x}, ${y}) rotate(${tilt})`}>
                  <ellipse rx="12" ry="6.5" fill="#cb5772" opacity=".85" />
                  <ellipse rx="6.5" ry="2.5" fill="#8f3654" />
                </g>
              ))}
              {Array.from({ length: count }, (_, i) => (
                <circle key={i} cx={(13 + i * 47) % 320} cy={23 + ((i * 19) % 51)}
                  r={i % 3 === 0 ? 2.9 : 2} className="glucose-particle" />
              ))}
            </g>
          ))}
        </g>
      </g>
      <rect x="2" y="10" width="316" height="76" rx="38" fill="none" stroke="#a75770" strokeWidth="2" />
    </svg>
  );
}

export default function GlucoseFlow({ reading, flow, context = 'Latest reading' }) {
  const id = useId();
  return (
    <figure className="glucose-card glass">
      <figcaption>
        <p className="glucose-kicker">{context} · {slotLabel(reading.slot)}{reading.date ? ` · ${formatDate(reading.date)}` : ''}</p>
        <p className="glucose-value"><strong>{reading.value} <small>mg/dL</small></strong><span>{STATUS[flow.status].label}</span></p>
        <p className="glucose-comparison">{flow.comparison}</p>
        <p className="glucose-note">Illustration only. More dots represent a higher reading, not faster blood flow.</p>
      </figcaption>
      <Vessel count={flow.particles} maskId={`${id}-vessel`} paintId={`${id}-blood`} key={`${reading.date}-${reading.slot}-${reading.value}`} />
    </figure>
  );
}
