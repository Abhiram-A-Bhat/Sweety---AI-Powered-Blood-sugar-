import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { todayLocal } from '../lib/slots';
import ReportsPanel from '../components/ReportsPanel';
import ReadingsPage from './ReadingsPage';

export default function DoctorPatientPage() {
  const { patientId } = useParams();
  const [patient, setPatient] = useState(null);
  const [view, setView] = useState('reports');
  const load = useCallback(
    async (type, date) => {
      const res = await api.patientReport(patientId, type, date);
      setPatient(res.patient);
      return res;
    },
    [patientId],
  );
  useEffect(() => setPatient(null), [patientId]);

  return (
    <div>
      <p>
        <Link to="/doctor">My patients</Link>
      </p>
      <header className="page-head">
        <div>
          <h1>{patient ? patient.name : 'Patient'}</h1>
          <p className="muted">Read-only view shared by the patient.</p>
        </div>
        <div className="tabs" role="tablist" aria-label="View">
          <button role="tab" aria-selected={view === 'reports'} className={`tab${view === 'reports' ? ' is-active' : ''}`} onClick={() => setView('reports')}>
            Reports
          </button>
          <button role="tab" aria-selected={view === 'readings'} className={`tab${view === 'readings' ? ' is-active' : ''}`} onClick={() => setView('readings')}>
            Readings
          </button>
        </div>
      </header>
      {view === 'reports' ? <ReportsPanel load={load} today={todayLocal()} /> : <ReadingsPage patientId={patientId} />}
    </div>
  );
}
