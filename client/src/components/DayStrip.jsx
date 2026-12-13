import { SLOTS } from '../lib/slots';
import StatusBadge from './StatusBadge';

/**
 * The day at a glance: four cells, one per slot, like a pill organiser.
 * An empty cell invites a reading; a filled one shows its value.
 */
export default function DayStrip({ readings, onPickEmpty, onPickReading, selectedSlot }) {
  const bySlot = Object.fromEntries(readings.map((r) => [r.slot, r]));
  return (
    <ol className="day-strip" aria-label="Readings for this day">
      {SLOTS.map((slot) => {
        const reading = bySlot[slot.key];
        const selected = selectedSlot === slot.key;
        return (
          <li key={slot.key} className={`strip-cell${reading ? ` is-filled status-${reading.status}` : ' is-empty'}${selected ? ' is-selected' : ''}`}>
            <button
              type="button"
              onClick={() => (reading ? onPickReading?.(reading) : onPickEmpty?.(slot.key))}
              aria-label={reading ? `${slot.label}: ${reading.value} mg/dl. Edit` : `${slot.label}: not logged. Add`}
            >
              <span className="strip-slot">{slot.label}</span>
              {reading ? (
                <>
                  <span className="strip-value">
                    {reading.value}
                    <small>mg/dl</small>
                  </span>
                  <StatusBadge status={reading.status} />
                </>
              ) : (
                <span className="strip-empty">Add reading</span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
