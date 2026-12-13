import { useEffect, useState } from 'react';
import ReportView from './ReportView';

const TABS = [
  { type: 'daily', label: 'Daily' },
  { type: 'month-to-date', label: 'Month to date' },
  { type: 'monthly', label: 'Previous month' },
];

/**
 * Date picker + tabs for the three reports. `load(type, date)` returns a
 * report; it is the patient's own API or a doctor's view of a patient.
 */
export default function ReportsPanel({ load, today, initialDate, emptyAction }) {
  const [date, setDate] = useState(initialDate || today);
  const [type, setType] = useState('daily');
  const [state, setState] = useState({ loading: true, report: null, error: '' });

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: '' }));
    load(type, date)
      .then((res) => !cancelled && setState({ loading: false, report: res.report, error: '' }))
      .catch((err) => !cancelled && setState({ loading: false, report: null, error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [load, type, date]);

  return (
    <div className="reports-panel">
      <div className="reports-controls">
        <div className="field inline">
          <label htmlFor="report-date">Selected date</label>
          <input id="report-date" type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <div className="tabs" role="tablist" aria-label="Report type">
          {TABS.map((tab) => (
            <button
              key={tab.type}
              role="tab"
              aria-selected={type === tab.type}
              className={`tab${type === tab.type ? ' is-active' : ''}`}
              onClick={() => setType(tab.type)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" aria-busy={state.loading}>
        {state.error && <p className="form-error">{state.error}</p>}
        {state.report && <ReportView report={state.report} emptyAction={emptyAction} />}
        {state.loading && !state.report && <p className="muted">Loading report…</p>}
      </div>
    </div>
  );
}
