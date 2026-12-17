import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { todayLocal } from '../lib/slots';
import { useAiEnabled } from '../lib/ai';
import { useAuth } from '../auth/AuthContext';
import ReportsPanel from '../components/ReportsPanel';

export default function ReportsPage() {
  const [params] = useSearchParams();
  const load = useCallback((type, date) => api.report(type, date), []);
  const explain = useCallback((type, date) => api.explainReport(type, date), []);
  const aiOn = useAiEnabled();
  const { user } = useAuth();
  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Reports</h1>
          <p className="muted">Pick a date. Month to date runs from the 1st to that date; previous month is the whole month before it.</p>
        </div>
      </header>
      <ReportsPanel
        load={load}
        explain={aiOn ? explain : undefined}
        printTitle={`Sweety report for ${user.name}`}
        today={todayLocal()}
        initialDate={params.get('date') || undefined}
        emptyAction={
          <Link className="btn btn-primary" to="/">
            Add a reading
          </Link>
        }
      />
    </div>
  );
}
