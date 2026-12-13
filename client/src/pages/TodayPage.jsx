import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDate, todayLocal } from '../lib/slots';
import DayStrip from '../components/DayStrip';
import ReadingForm from '../components/ReadingForm';

/** Home for patients: pick a day, see its four slots, add or edit a reading. */
export default function TodayPage() {
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const [readings, setReadings] = useState([]);
  const [editing, setEditing] = useState(null);
  const [slot, setSlot] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async (d) => {
    try {
      const res = await api.listReadings({ from: d, to: d, limit: 10 });
      setReadings(res.data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load(date);
  }, [date, load]);

  async function save(values) {
    if (editing) await api.updateReading(editing.id, values);
    else await api.createReading(values);
    await load(values.date);
    if (values.date !== date) setDate(values.date);
    if (editing) setEditing(null);
    setSlot('');
  }

  async function remove(reading) {
    if (!window.confirm(`Delete the ${reading.slotLabel} reading of ${reading.value} mg/dl?`)) return;
    await api.deleteReading(reading.id);
    setEditing(null);
    load(date);
  }

  const logged = readings.length;
  return (
    <div className="today">
      <header className="page-head">
        <div>
          <h1>{date === today ? 'Today' : formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
          <p className="muted">
            {logged === 4 ? 'All four readings logged.' : `${logged} of 4 readings logged.`}{' '}
            <Link to={`/reports?date=${date}`}>See this day's report</Link>
          </p>
        </div>
        <div className="field inline">
          <label htmlFor="day">Day</label>
          <input id="day" type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}

      <DayStrip
        readings={readings}
        selectedSlot={editing ? editing.slot : slot}
        onPickEmpty={(key) => {
          setEditing(null);
          setSlot(key);
        }}
        onPickReading={(r) => setEditing(r)}
      />

      <section className="panel" aria-labelledby="form-title">
        <div className="panel-head">
          <h2 id="form-title">{editing ? `Edit ${editing.slotLabel} reading` : 'Add a reading'}</h2>
          {editing && (
            <button className="btn btn-danger" onClick={() => remove(editing)}>
              Delete reading
            </button>
          )}
        </div>
        <ReadingForm
          key={editing ? `edit-${editing.id}` : 'new'}
          initial={editing}
          defaultDate={date}
          defaultSlot={slot}
          existing={readings}
          today={today}
          onSubmit={save}
          onCancel={editing ? () => setEditing(null) : undefined}
          onDateChange={(d) => d && d <= today && setDate(d)}
        />
      </section>
    </div>
  );
}
