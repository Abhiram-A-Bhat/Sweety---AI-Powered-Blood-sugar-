import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { todayLocal } from '../lib/slots';
import { useAiEnabled } from '../lib/ai';
import ReportsPanel from '../components/ReportsPanel';
import ReadingsPage from './ReadingsPage';
import { Tabs } from '../components/ui';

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
  const explain = useCallback((type, date) => api.patientExplainReport(patientId, type, date), [patientId]);
  const aiOn = useAiEnabled();
  useEffect(() => setPatient(null), [patientId]);

  return (
    <div>
      <p className="back-link">
        <Link to="/doctor">My patients</Link>
      </p>
      <header className="page-head">
        <div>
          <h1>{patient ? patient.name : 'Patient'}</h1>
          <p className="muted">Read-only view shared by the patient.</p>
        </div>
        <Tabs
          label="View"
          value={view}
          onChange={setView}
          items={[
            { value: 'reports', label: 'Reports' },
            { value: 'readings', label: 'Readings' },
          ]}
        />
      </header>
      <div key={view} className="report-enter">
        {view === 'reports' ? <ReportsPanel
            load={load}
            explain={aiOn ? explain : undefined}
            explainNote="Written by AI from the patient's readings. Check the data before acting on it."
            today={todayLocal()}
            printTitle={patient ? `Sweety report for ${patient.name}` : 'Sweety report'}
          /> : <ReadingsPage patientId={patientId} />}
      </div>
    </div>
  );
}
