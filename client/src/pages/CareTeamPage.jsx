import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDate, slotLabel } from '../lib/slots';
import { CheckMark, useConfirm } from '../components/ui';

/** Share reports with a doctor, and see the reminder log from the daily job. */
export default function CareTeamPage() {
  const [doctors, setDoctors] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState({ type: '', text: '', n: 0 });
  const [leaving, setLeaving] = useState(null);
  const confirm = useConfirm();

  const showError = (err) => setMessage((m) => ({ type: 'error', text: err.message, n: m.n + 1 }));
  const load = () => {
    api.listDoctors().then((r) => setDoctors(r.doctors)).catch(showError);
    api.reminders().then((r) => setReminders(r.reminders)).catch(showError);
  };
  useEffect(load, []);

  async function add(e) {
    e.preventDefault();
    try {
      const { doctor } = await api.addDoctor(email);
      setMessage((m) => ({ type: 'ok', text: `${doctor.name} can now see your reports.`, n: m.n + 1 }));
      setEmail('');
      load();
    } catch (err) {
      showError(err);
    }
  }

  async function remove(doctor) {
    const ok = await confirm({
      title: `Stop sharing with ${doctor.name}?`,
      body: 'They will no longer see your readings or reports. You can add them again at any time.',
      confirmLabel: 'Stop sharing',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.removeDoctor(doctor.id);
    } catch (err) {
      showError(err);
      return;
    }
    // Fold the doctor out of the list before it reloads.
    setLeaving(doctor.id);
    await new Promise((done) => setTimeout(done, 320));
    setLeaving(null);
    setMessage((m) => ({ type: 'ok', text: `${doctor.name} can no longer see your reports.`, n: m.n + 1 }));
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

      <section className="panel glass" aria-labelledby="doctors-title">
        <h2 id="doctors-title">Your doctors</h2>
        {doctors.length === 0 ? (
          <p className="muted">You haven't shared your reports with a doctor yet.</p>
        ) : (
          <ul className="plain-list">
            {doctors.map((d, i) => (
              <li key={d.id} className={`row-enter${leaving === d.id ? ' row-leave' : ''}`} style={{ '--i': i }}>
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
          <p key={message.n} className={message.type === 'error' ? 'form-error shake-0' : 'form-ok'} role="status">
            {message.type !== 'error' && <CheckMark />}
            {message.text}
          </p>
        )}
      </section>

      <section className="panel glass" aria-labelledby="reminders-title">
        <h2 id="reminders-title">Reminders</h2>
        <p className="muted">Each evening Sweety notes the days where fewer than four readings were logged.</p>
        {reminders.length === 0 ? (
          <p>No reminders. Every day so far has all four readings.</p>
        ) : (
          <ul className="plain-list reminders">
            {reminders.map((r, i) => (
              <li key={r.id} className="row-enter" style={{ '--i': i }}>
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
