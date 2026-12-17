import { useEffect, useId, useRef, useState } from 'react';
import { SLOTS, todayLocal, validateReading, MESSAGES } from '../lib/slots';
import { CheckMark, Pulse } from './ui';

/**
 * Add or edit one reading.
 * - `existing`: readings already saved on the chosen date (used to warn
 *   about a taken slot or a full day before sending anything)
 * - `onSubmit(values)`: should throw an ApiError on failure; its message is
 *   shown next to the field the server names.
 * - `draft` / `draftErrors`: starting values (and their rule messages) from
 *   the plain-word entry box, used when not editing.
 */
export default function ReadingForm({
  initial = null,
  defaultDate,
  defaultSlot = '',
  existing = [],
  today = todayLocal(),
  onSubmit,
  onCancel,
  onDateChange,
  draft = null,
  draftErrors = null,
}) {
  const id = useId();
  const start = initial ?? draft ?? {};
  const [values, setValues] = useState({
    date: start.date ?? defaultDate ?? today,
    slot: start.slot ?? defaultSlot,
    value: start.value != null ? String(start.value) : '',
    note: initial?.note ?? '',
  });
  const [errors, setErrors] = useState(initial ? {} : draftErrors || {});
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState('');
  // Bumped on every refused submit so the same error can shake again.
  const [attempt, setAttempt] = useState(0);

  // Keep the slot and date in sync when the parent changes them (e.g. tapping
  // an empty cell). Only changes count, so a draft's starting values stay.
  const lastSlot = useRef(defaultSlot);
  useEffect(() => {
    if (lastSlot.current === defaultSlot) return;
    lastSlot.current = defaultSlot;
    if (!initial && defaultSlot) setValues((v) => ({ ...v, slot: defaultSlot }));
  }, [defaultSlot, initial]);
  const lastDate = useRef(defaultDate);
  useEffect(() => {
    if (lastDate.current === defaultDate) return;
    lastDate.current = defaultDate;
    if (!initial && defaultDate) setValues((v) => ({ ...v, date: defaultDate }));
  }, [defaultDate, initial]);

  // Only readings on the chosen date count. Right after the date changes, the
  // parent may still be passing the previous day's readings.
  const others = existing.filter((r) => r.date === values.date && r.id !== initial?.id);
  const takenSlots = new Set(others.map((r) => r.slot));

  function update(field, value) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined, form: undefined }));
    setSaved('');
    if (field === 'date' && onDateChange) onDateChange(value);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validateReading(values, { today, existing: others });
    if (Object.keys(found).length) {
      setSaved(''); // an earlier "Reading saved." must not sit next to the error
      setErrors(found);
      setAttempt((a) => a + 1);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        date: values.date,
        slot: values.slot,
        value: Number(values.value),
        note: values.note.trim() || null,
      });
      setSaved(initial ? 'Reading updated.' : 'Reading saved.');
      if (!initial) setValues((v) => ({ ...v, slot: '', value: '', note: '' }));
    } catch (err) {
      setSaved('');
      const field = ['date', 'slot', 'value', 'note'].includes(err.field) ? err.field : 'form';
      // The 4-per-day rule is about the whole day, so show it at form level.
      setErrors({ [err.message === MESSAGES.maxPerDay ? 'form' : field]: err.message });
      setAttempt((a) => a + 1);
    } finally {
      setSubmitting(false);
    }
  }

  const err = (field) =>
    errors[field] ? (
      <p className="field-error" id={`${id}-${field}-error`} role="alert">
        {errors[field]}
      </p>
    ) : null;
  const described = (field) => (errors[field] ? `${id}-${field}-error` : undefined);
  const dayFull = !initial && others.length >= 4;
  // A refused field shakes its head; alternating names restarts the animation.
  const fieldClass = (field, base = 'field') => `${base}${errors[field] ? ` has-error shake-${attempt % 2}` : ''}`;

  return (
    <form className="reading-form" onSubmit={handleSubmit} noValidate aria-label={initial ? 'Edit reading' : 'Add reading'}>
      {errors.form && (
        <p className={`form-error shake-${attempt % 2}`} role="alert">
          {errors.form}
        </p>
      )}
      {dayFull && !errors.form && <p className="form-note">All four readings for this day are saved.</p>}

      <div className={fieldClass('date')}>
        <label htmlFor={`${id}-date`}>Date</label>
        <input
          id={`${id}-date`}
          type="date"
          max={today}
          value={values.date}
          aria-invalid={Boolean(errors.date)}
          aria-describedby={described('date')}
          onChange={(e) => update('date', e.target.value)}
        />
        {err('date')}
      </div>

      <fieldset className={fieldClass('slot', 'field slot-picker')} aria-describedby={described('slot')}>
        <legend>Time slot</legend>
        <div className="slot-options">
          {SLOTS.map((slot) => {
            const taken = takenSlots.has(slot.key);
            return (
              <label key={slot.key} className={`slot-option${values.slot === slot.key ? ' is-selected' : ''}${taken ? ' is-taken' : ''}`}>
                <input
                  type="radio"
                  name={`${id}-slot`}
                  value={slot.key}
                  checked={values.slot === slot.key}
                  onChange={() => update('slot', slot.key)}
                />
                <span className="slot-led" aria-hidden="true" />
                <span>{slot.label}</span>
                {taken && <small>Logged</small>}
              </label>
            );
          })}
        </div>
        {err('slot')}
      </fieldset>

      <div className={fieldClass('value')}>
        <label htmlFor={`${id}-value`}>Glucose value</label>
        <div className="value-input lcd">
          <input
            id={`${id}-value`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 112"
            value={values.value}
            aria-invalid={Boolean(errors.value)}
            aria-describedby={described('value')}
            onChange={(e) => update('value', e.target.value)}
          />
          <span className="unit">mg/dl</span>
        </div>
        {err('value')}
      </div>

      <div className="field">
        <label htmlFor={`${id}-note`}>
          Note <span className="optional">(optional)</span>
        </label>
        <input
          id={`${id}-note`}
          maxLength={500}
          placeholder="e.g. skipped evening walk"
          value={values.note}
          onChange={(e) => update('note', e.target.value)}
        />
      </div>

      <div className="form-actions">
        <button type="submit" className={`btn btn-primary${submitting ? ' is-busy' : ''}`} disabled={submitting}>
          {submitting && <Pulse />}
          {submitting ? 'Saving…' : initial ? 'Save changes' : 'Save reading'}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
        <span className="saved" role="status">
          {saved && <CheckMark key={saved + attempt} />}
          {saved}
        </span>
      </div>
    </form>
  );
}
