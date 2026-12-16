import { SLOTS } from './slots.js';

/** Same display targets as server/src/utils/slots.js, not input validation limits. */
export function describeGlucose(reading) {
  if (!reading || !SLOTS.some(({ key }) => key === reading.slot)) return null;
  if (!Number.isInteger(reading.value) || reading.value < 40 || reading.value > 600) return null;

  const { value } = reading;
  const fasting = reading.slot === 'morning_fasting';
  const upper = fasting ? 130 : 180;
  const status = value < 70 ? 'low'
    : fasting && value < 80 ? 'below_target'
    : (fasting ? value > upper : value >= upper) ? 'high'
    : 'in_target';
  const distance = status === 'low' ? 70 - value
    : status === 'below_target' ? 80 - value
    : status === 'high' ? value - upper
    : null;
  const comparison = status === 'in_target' ? (fasting ? 'Fasting target: 80–130 mg/dL.' : 'After-meal target: under 180 mg/dL.')
    : status === 'high' && distance === 0 ? 'At the after-meal limit (180 mg/dL).'
    : status === 'high' ? `${distance} mg/dL above ${upper}.`
    : `${distance} mg/dL below ${status === 'low' ? 70 : 80}.`;

  // Density describes the reading; color intensity describes distance from
  // the relevant boundary. Neither encodes the speed of blood flow.
  const particles = Math.min(28, Math.round(3 + value / 10));
  const intensity = Math.min(100, 20 + (distance ?? 0) * (status === 'high' ? 1 : 2.6));
  return { status, comparison, particles, intensity };
}

/** Latest by logged day and meal slot, not by last edit time. */
export function latestGlucose(readings = []) {
  return readings.reduce((latest, item) => {
    if (!describeGlucose(item)) return latest;
    if (!latest || item.date > latest.date) return item;
    if (item.date !== latest.date) return latest;
    const order = (reading) => SLOTS.findIndex(({ key }) => key === reading.slot);
    return order(item) > order(latest) ? item : latest;
  }, null);
}

export function glucoseAccent(flow) {
  return flow ? {
    'data-glucose-status': flow.status,
    style: { '--glucose-intensity': `${flow.intensity}%` },
  } : {};
}
