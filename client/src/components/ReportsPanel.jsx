import { useEffect, useState } from 'react';
import AiExplain from './AiExplain';
import ReportView from './ReportView';
import { Loading, Tabs } from './ui';

const TABS = [
  { type: 'daily', label: 'Daily' },
  { type: 'month-to-date', label: 'Month to date' },
  { type: 'monthly', label: 'Previous month' },
];

/**
 * Date picker + tabs for the three reports. `load(type, date)` returns a
 * report; it is the patient's own API or a doctor's view of a patient.
 * `explain(type, date)`, when given, adds the AI "Explain this report" button.
 * `printTitle` heads the printed page ("Sweety report for Asha").
 */
export default function ReportsPanel({ load, today, initialDate, emptyAction, explain, explainNote, printTitle = 'Sweety report' }) {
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
      <p className="print-only print-title">{printTitle}</p>
      <div className="reports-controls">
        <div className="field inline">
          <label htmlFor="report-date">Selected date</label>
          <input id="report-date" type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <Tabs
          label="Report type"
          value={type}
          onChange={setType}
          items={TABS.map((t) => ({ value: t.type, label: t.label }))}
        />
        {state.report && (
          <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
            Print or save as PDF
          </button>
        )}
      </div>
      <div role="tabpanel" aria-busy={state.loading}>
        {state.error && <p className="form-error">{state.error}</p>}
        {state.report && (
          // Keyed on the report shown, so a new report fades in and its numbers count up.
          <div key={`${state.report.type}-${state.report.range.start}-${state.report.range.end}`} className={`report-enter${state.loading ? ' is-stale' : ''}`}>
            <ReportView report={state.report} emptyAction={emptyAction} />
            {explain && !state.report.isEmpty && (
              <AiExplain load={() => explain(state.report.type, state.report.selectedDate)} disclaimer={explainNote} />
            )}
          </div>
        )}
        {state.loading && !state.report && <Loading>Loading report…</Loading>}
      </div>
    </div>
  );
}
