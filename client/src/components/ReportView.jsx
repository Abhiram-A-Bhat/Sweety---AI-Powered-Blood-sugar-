import { lazy, Suspense } from 'react';
import { formatDate, SLOTS } from '../lib/slots';
import { describeGlucose, glucoseAccent, latestGlucose } from '../lib/glucoseFlow';
import GlucoseFlow from './GlucoseFlow';
import StatusBadge from './StatusBadge';
import { CountUp } from '../lib/motion';

const GlucoseChart = lazy(() => import('./GlucoseChart'));

function rangeText({ start, end }) {
  if (start === end) return formatDate(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${formatDate(start, { day: 'numeric', month: 'short' })} – ${formatDate(end)}`;
}

/** Shows one report: highest, lowest, average, count, then details. */
export default function ReportView({ report, emptyAction }) {
  const { stats } = report;
  // The report can mix fasting and after-meal readings. Show the most recent
  // individual reading, not a period average compared with a slot target.
  const reading = report.isEmpty ? null : latestGlucose(report.readings);
  const flow = describeGlucose(reading);

  return (
    <section className="report" {...glucoseAccent(flow)} aria-labelledby={`report-${report.type}`}>
      <header className="report-head">
        <h2 id={`report-${report.type}`}>{report.title}</h2>
        <p className="report-range">{rangeText(report.range)}</p>
      </header>

      {report.isEmpty ? (
        <div className="empty-state glass">
          <svg className="bob" viewBox="0 0 48 48" aria-hidden="true" width="48" height="48">
            <path d="M24 6c7 9.5 12 15.5 12 21.5a12 12 0 0 1-24 0C12 21.5 17 15.5 24 6z" fill="none" stroke="currentColor" strokeWidth="2.5" />
          </svg>
          <p className="empty-title">No readings in this period yet.</p>
          <p className="muted">Once readings are logged for these dates, the highest, lowest and average will appear here.</p>
          {emptyAction}
        </div>
      ) : (
        <>
          {flow && <GlucoseFlow flow={flow} reading={reading} context="Latest in this report" />}
          <dl className="stats glass">
            {[
              { label: 'Average', value: stats.average, decimals: 1, unit: true },
              { label: 'Highest', value: stats.highest, unit: true },
              { label: 'Lowest', value: stats.lowest, unit: true },
              { label: 'Readings', value: stats.count },
            ].map((s, i) => (
              <div className="stat" key={s.label} style={{ '--i': i }}>
                <dt>{s.label}</dt>
                <dd className="lcd">
                  <CountUp value={s.value} decimals={s.decimals} duration={900} className="lcd-digits" />
                  {s.unit && <small>mg/dl</small>}
                </dd>
              </div>
            ))}
          </dl>

          <div className="in-target">
            <p>
              <strong>{report.inTargetPercent}%</strong> of readings in target
              {report.statusCounts.low > 0 && (
                <>
                  {' '}
                  and <strong>{report.statusCounts.low}</strong> low {report.statusCounts.low === 1 ? 'reading' : 'readings'}
                </>
              )}
              .
            </p>
            {/* Share of readings in each band, filling from the left. */}
            <div className="range-bar" aria-hidden="true">
              {['low', 'below_target', 'in_target', 'high'].map((k) =>
                report.statusCounts[k] > 0 ? (
                  <span key={k} className={`range-seg status-${k}`} style={{ flexGrow: report.statusCounts[k] }} />
                ) : null,
              )}
            </div>
          </div>

          {report.type !== 'daily' && (
            <Suspense fallback={<div className="chart-placeholder glass">Loading chart…</div>}>
              <GlucoseChart series={report.series} />
            </Suspense>
          )}

          {report.type !== 'daily' && (
            <table className="slot-table glass-table">
              <caption>Average by time slot</caption>
              <thead>
                <tr>
                  <th scope="col">Slot</th>
                  <th scope="col">Readings</th>
                  <th scope="col">Average</th>
                </tr>
              </thead>
              <tbody>
                {report.slotAverages.map((s, i) => (
                  <tr key={s.slot} className="row-enter" style={{ '--i': i }}>
                    <th scope="row">{s.label}</th>
                    <td>{s.count}</td>
                    <td>{s.average != null ? `${s.average.toFixed(1)} mg/dl` : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {report.type === 'daily' && (
            <table className="readings-table glass-table">
              <caption>Readings on this day</caption>
              <thead>
                <tr>
                  <th scope="col">Slot</th>
                  <th scope="col">Value</th>
                  <th scope="col">Status</th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {SLOTS.map((slot, i) => {
                  const r = report.readings.find((x) => x.slot === slot.key);
                  return (
                    <tr key={slot.key} className={`row-enter${r ? '' : ' is-missing'}`} style={{ '--i': i }}>
                      <th scope="row">{slot.label}</th>
                      <td>{r ? `${r.value} mg/dl` : 'Not logged'}</td>
                      <td>{r ? <StatusBadge status={r.status} /> : null}</td>
                      <td>{r?.note || ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
