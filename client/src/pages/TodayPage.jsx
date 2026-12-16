import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDate, SLOTS, todayLocal } from '../lib/slots';
import { describeGlucose, glucoseAccent, latestGlucose } from '../lib/glucoseFlow';
import GlucoseFlow from '../components/GlucoseFlow';
import DayStrip from '../components/DayStrip';
import QuickEntry from '../components/QuickEntry';
import { useAiEnabled } from '../lib/ai';
import ReadingForm from '../components/ReadingForm';
import { DayProgress, useConfirm } from '../components/ui';

/** Home for patients: pick a day, see its four slots, add or edit a reading. */
export default function TodayPage() {
  const today = todayLocal();
  const confirm = useConfirm();
  const [date, setDate] = useState(today);
  // Readings and the date they belong to are stored together so the strip
  // can tell "new day" apart from "new reading on this day".
  const [loaded, setLoaded] = useState({ date: null, readings: [] });
  const [editing, setEditing] = useState(null);
  const [slot, setSlot] = useState('');
  const [error, setError] = useState('');
  // A draft from the plain-word box: its values, rule messages and a counter
  // that gives the form a fresh start each time.
  const [draft, setDraft] = useState(null);
  const aiOn = useAiEnabled();

  // Only the answer to the newest request is shown, so flicking through days
  // quickly can't leave another day's readings on screen.
  const latest = useRef(0);

  const load = useCallback(async (d) => {
    const request = ++latest.current;
    try {
      const res = await api.listReadings({ from: d, to: d, limit: 10 });
      if (request !== latest.current) return;
      setLoaded({ date: d, readings: res.data });
      setError('');
    } catch (err) {
      if (request === latest.current) setError(err.message);
    }
  }, []);

  useEffect(() => {
    load(date);
  }, [date, load]);

  const readings = loaded.readings;

  async function save(values) {
    if (editing) await api.updateReading(editing.id, values);
    else await api.createReading(values);
    await load(values.date);
    if (values.date !== date) setDate(values.date);
    if (editing) setEditing(null);
    setSlot('');
    setDraft(null);
  }

  async function remove(reading) {
    const ok = await confirm({
      title: 'Delete this reading?',
      body: `The ${reading.slotLabel} reading of ${reading.value} mg/dl will be removed from your log and reports.`,
      confirmLabel: 'Delete reading',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteReading(reading.id);
      setEditing(null);
      await load(date);
    } catch (err) {
      setError(err.message);
    }
  }

  const logged = readings.length;
  const visibleReadings = loaded.date === date ? readings : [];
  const focusedReading = visibleReadings.find((r) => r.id === editing?.id);
  const flowReading = focusedReading || latestGlucose(visibleReadings);
  const flow = describeGlucose(flowReading);
  return (
    <div className="today" {...glucoseAccent(flow)}>
      <header className="page-head">
        <div className="page-title-row">
          <DayProgress slots={SLOTS} readings={readings} />
          <div>
            <h1>{date === today ? 'Today' : formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
            <p className="muted">
              {logged === 4 ? 'All four readings logged.' : `${logged} of 4 readings logged.`}{' '}
              <Link to={`/reports?date=${date}`}>See this day's report</Link>
            </p>
          </div>
        </div>
        <div className="field inline">
          <label htmlFor="day">Day</label>
          <input id="day" type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
      </header>

      {error && <p className="form-error" role="alert">{error}</p>}

      {flow && <GlucoseFlow flow={flow} reading={flowReading} context={focusedReading ? 'Selected reading' : 'Latest reading'} />}

      <DayStrip
        date={loaded.date}
        readings={readings}
        selectedSlot={editing ? editing.slot : slot}
        onPickEmpty={(key) => {
          setEditing(null);
          setSlot(key);
        }}
        onPickReading={(r) => {
          setDraft(null);
          setEditing(r);
        }}
      />

      <section className={`panel glass form-panel${editing ? ' is-editing' : ''}`} aria-labelledby="form-title">
        <div className="panel-head" key={editing ? `e-${editing.id}` : 'add'}>
          <h2 id="form-title">{editing ? `Edit ${editing.slotLabel} reading` : 'Add a reading'}</h2>
          {editing && (
            <button className="btn btn-danger" onClick={() => remove(editing)}>
              Delete reading
            </button>
          )}
        </div>
        {aiOn && !editing && (
          <QuickEntry
            onDraft={(values, errors) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(values.date || '') && values.date <= today) setDate(values.date);
              setSlot(values.slot || '');
              setDraft((d) => ({ values, errors, n: (d?.n ?? 0) + 1 }));
            }}
          />
        )}
        <ReadingForm
          key={editing ? `edit-${editing.id}` : draft ? `draft-${draft.n}` : 'new'}
          initial={editing}
          draft={editing ? null : draft?.values}
          draftErrors={editing ? null : draft?.errors}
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
