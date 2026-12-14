import { useRef } from 'react';
import { SLOTS } from '../lib/slots';
import { CountUp } from '../lib/motion';
import StatusBadge from './StatusBadge';

/**
 * The day at a glance: four meters, one per slot. Each shows its reading on
 * an LCD with a status light above it; an empty one invites a reading.
 *
 * Motion follows what happened to the slot:
 * - a new reading: a drop falls onto the strip and the LCD counts up
 * - a changed reading: the LCD flickers and counts from the old value
 * - a deleted reading: the old value evaporates and the slot empties
 * - a different day: the four meters turn over one after another
 */
export default function DayStrip({ date, readings, onPickEmpty, onPickReading, selectedSlot }) {
  const bySlot = Object.fromEntries(readings.map((r) => [r.slot, r]));
  // Work out what changed since the last set of readings, once per new set.
  // Compared by array identity, so re-renders for other reasons (picking a
  // cell) don't replay the animations.
  const prev = useRef({ date, readings, bySlot, changes: {}, run: 0 });
  if (prev.current.readings !== readings) {
    const sameDay = prev.current.date === date;
    const changes = {};
    for (const slot of SLOTS) {
      const before = prev.current.bySlot[slot.key];
      const now = bySlot[slot.key];
      if (!sameDay) changes[slot.key] = { kind: 'day' };
      else if (!before && now) changes[slot.key] = { kind: 'filled' };
      else if (before && !now) changes[slot.key] = { kind: 'cleared', old: before.value };
      else if (before && now && (before.value !== now.value || before.id !== now.id)) changes[slot.key] = { kind: 'updated', old: before.value };
    }
    prev.current = { date, readings, bySlot, changes, run: prev.current.run + 1 };
  }
  const active = prev.current.changes;
  const runKey = prev.current.run;

  return (
    <ol className="day-strip" aria-label="Readings for this day">
      {SLOTS.map((slot, i) => {
        const reading = bySlot[slot.key];
        const selected = selectedSlot === slot.key;
        const change = active[slot.key];
        const cls = [
          'strip-cell',
          reading ? `is-filled status-${reading.status}` : 'is-empty',
          selected && 'is-selected',
          change && `just-${change.kind}`,
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <li key={change ? `${slot.key}-${runKey}` : slot.key} className={cls} style={{ '--i': i }}>
            <button
              type="button"
              onClick={() => (reading ? onPickReading?.(reading) : onPickEmpty?.(slot.key))}
              aria-label={reading ? `${slot.label}: ${reading.value} mg/dl. Edit` : `${slot.label}: not logged. Add`}
              aria-pressed={selected}
            >
              <span className="strip-led" aria-hidden="true" />
              <span className="strip-slot">{slot.label}</span>
              {reading ? (
                <>
                  <span className="lcd strip-lcd">
                    <span className="strip-value">
                      <CountUp
                        value={reading.value}
                        from={change?.kind === 'updated' ? change.old : change?.kind === 'filled' || change?.kind === 'day' ? 0 : reading.value}
                        duration={change?.kind === 'day' ? 500 : 800}
                        runKey={runKey}
                        className="lcd-digits"
                      />
                      <small>mg/dl</small>
                    </span>
                  </span>
                  <StatusBadge status={reading.status} />
                  {change?.kind === 'filled' && (
                    <span className="drop-fall" aria-hidden="true">
                      <svg viewBox="0 0 32 32" width="22" height="22">
                        <path d="M16 3c5 7 9 11.5 9 16a9 9 0 0 1-18 0c0-4.5 4-9 9-16z" fill="#c41e3a" />
                      </svg>
                      <span className="splash" />
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="strip-empty">
                    <span className="plus" aria-hidden="true" />
                    Add reading
                  </span>
                  {change?.kind === 'cleared' && (
                    <span className="ghost-value" aria-hidden="true">
                      {change.old}
                    </span>
                  )}
                </>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
