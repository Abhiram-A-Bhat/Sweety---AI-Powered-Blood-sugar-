import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDate, slotLabel } from '../lib/slots';

/** Share reports with a doctor, and see the reminder log from the daily job. */
export default function CareTeamPage() {
  const [doctors, setDoctors] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  const load = () => {
    api.listDoctors().then((r) => setDoctors(r.doctors));
    api.reminders().then((r) => setReminders(r.reminders));
  };
  useEffect(load, []);

  async function add(e) {
    e.preventDefault();
    try {
      const { doctor } = await api.addDoctor(email);
      setMessage({ type: 'ok', text: `${doctor.name} can now see your reports.` });
      setEmail('');
      load();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function remove(doctor) {
    if (!window.confirm(`Stop sharing your reports with ${doctor.name}?`)) return;
    await api.removeDoctor(doctor.id);
    setMessage({ type: 'ok', text: `${doctor.name} can no longer see your reports.` });
    load();
  }

  return (
    <div className="care-team">
      <header className="page-head">
        <div>
          <h1>Care team</h1>
          <p className="muted">Doctors you add can view your readings and reports. They cannot change anything.</p>
        </div>
      </header>

      <section className="panel" aria-labelledby="doctors-title">
        <h2 id="doctors-title">Your doctors</h2>
        {doctors.length === 0 ? (
          <p className="muted">You haven't shared your reports with a doctor yet.</p>
        ) : (
          <ul className="plain-list">
            {doctors.map((d) => (
              <li key={d.id}>
                <span>
                  <strong>{d.name}</strong> <span className="muted">{d.email}</span>
                </span>
                <button className="btn btn-link danger" onClick={() => remove(d)}>
                  Stop sharing
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className="inline-form" onSubmit={add} noValidate>
          <div className="field">
            <label htmlFor="doctor-email">Doctor's email</label>
            <input id="doctor-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="doctor@sweety.app" />
          </div>
          <button className="btn btn-primary">Share my reports</button>
        </form>
        {message.text && (
          <p className={message.type === 'error' ? 'form-error' : 'form-ok'} role="status">
            {message.text}
          </p>
        )}
      </section>

      <section className="panel" aria-labelledby="reminders-title">
        <h2 id="reminders-title">Reminders</h2>
        <p className="muted">Each evening Sweety notes the days where fewer than four readings were logged.</p>
        {reminders.length === 0 ? (
          <p>No reminders. Every day so far has all four readings.</p>
        ) : (
          <ul className="plain-list reminders">
            {reminders.map((r) => (
              <li key={r.id}>
                <span className="reminder-date">{formatDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span>
                  {r.readingsCount} of 4 logged. Missing {r.missingSlots.map(slotLabel).join(', ')}.
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
