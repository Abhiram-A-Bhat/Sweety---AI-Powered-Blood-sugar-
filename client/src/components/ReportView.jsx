import { lazy, Suspense } from 'react';
import { formatDate, SLOTS } from '../lib/slots';
import StatusBadge from './StatusBadge';

const GlucoseChart = lazy(() => import('./GlucoseChart'));

function rangeText({ start, end }) {
  if (start === end) return formatDate(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${formatDate(start, { day: 'numeric', month: 'short' })} – ${formatDate(end)}`;
}

/** Shows one report: highest, lowest, average, count, then details. */
export default function ReportView({ report, emptyAction }) {
  const { stats } = report;

  return (
    <section className="report" aria-labelledby={`report-${report.type}`}>
      <header className="report-head">
        <h2 id={`report-${report.type}`}>{report.title}</h2>
        <p className="report-range">{rangeText(report.range)}</p>
      </header>

      {report.isEmpty ? (
        <div className="empty-state">
          <svg viewBox="0 0 48 48" aria-hidden="true" width="48" height="48">
            <path d="M24 6c7 9.5 12 15.5 12 21.5a12 12 0 0 1-24 0C12 21.5 17 15.5 24 6z" fill="none" stroke="currentColor" strokeWidth="2.5" />
          </svg>
          <p className="empty-title">No readings in this period yet.</p>
          <p className="muted">Once readings are logged for these dates, the highest, lowest and average will appear here.</p>
          {emptyAction}
        </div>
      ) : (
        <>
          <dl className="stats">
            <div className="stat">
              <dt>Average</dt>
              <dd>
                {stats.average.toFixed(1)}
                <small>mg/dl</small>
              </dd>
            </div>
            <div className="stat">
              <dt>Highest</dt>
              <dd>
                {stats.highest}
                <small>mg/dl</small>
              </dd>
            </div>
            <div className="stat">
              <dt>Lowest</dt>
              <dd>
                {stats.lowest}
                <small>mg/dl</small>
              </dd>
            </div>
            <div className="stat">
              <dt>Readings</dt>
              <dd>{stats.count}</dd>
            </div>
          </dl>

          <p className="in-target">
            <strong>{report.inTargetPercent}%</strong> of readings in target
            {report.statusCounts.low > 0 && (
              <>
                {' '}
                and <strong>{report.statusCounts.low}</strong> low {report.statusCounts.low === 1 ? 'reading' : 'readings'}
              </>
            )}
            .
          </p>

          {report.type !== 'daily' && (
            <Suspense fallback={<div className="chart-placeholder">Loading chart…</div>}>
              <GlucoseChart series={report.series} />
            </Suspense>
          )}

          {report.type !== 'daily' && (
            <table className="slot-table">
              <caption>Average by time slot</caption>
              <thead>
                <tr>
                  <th scope="col">Slot</th>
                  <th scope="col">Readings</th>
                  <th scope="col">Average</th>
                </tr>
              </thead>
              <tbody>
                {report.slotAverages.map((s) => (
                  <tr key={s.slot}>
                    <th scope="row">{s.label}</th>
                    <td>{s.count}</td>
                    <td>{s.average != null ? `${s.average.toFixed(1)} mg/dl` : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {report.type === 'daily' && (
            <table className="readings-table">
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
                {SLOTS.map((slot) => {
                  const r = report.readings.find((x) => x.slot === slot.key);
                  return (
                    <tr key={slot.key} className={r ? '' : 'is-missing'}>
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
