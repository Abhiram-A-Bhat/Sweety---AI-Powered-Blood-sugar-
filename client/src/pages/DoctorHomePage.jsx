import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDate } from '../lib/slots';

export default function DoctorHomePage() {
  const [patients, setPatients] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.patients().then((r) => setPatients(r.patients)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>My patients</h1>
          <p className="muted">Patients appear here once they add you to their care team using your email.</p>
        </div>
      </header>
      {error && <p className="form-error">{error}</p>}
      {patients && patients.length === 0 && (
        <div className="empty-state glass">
          <p className="empty-title">No patients yet.</p>
          <p className="muted">Ask a patient to open Care team in Sweety and enter your email address.</p>
        </div>
      )}
      {patients && patients.length > 0 && (
        <table className="readings-table full glass-table">
          <thead>
            <tr>
              <th scope="col">Patient</th>
              <th scope="col">Readings</th>
              <th scope="col">Last reading</th>
              <th scope="col"><span className="visually-hidden">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p, i) => (
              <tr key={p.id} className="row-enter" style={{ '--i': i }}>
                <th scope="row">
                  {p.name}
                  <span className="muted cell-sub">{p.email}</span>
                </th>
                <td className="num">{p.totalReadings}</td>
                <td>{p.lastReadingDate ? formatDate(p.lastReadingDate) : 'None yet'}</td>
                <td>
                  <Link to={`/doctor/patients/${p.id}`}>View reports</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
