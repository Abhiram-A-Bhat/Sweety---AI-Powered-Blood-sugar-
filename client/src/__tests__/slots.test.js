import { describe, expect, test } from 'vitest';
import { validateReading, todayLocal } from '../lib/slots';

describe('validateReading (client copy of the rules)', () => {
  const ok = { date: '2026-10-15', slot: 'after_lunch', value: '120' };
  const opts = { today: '2026-10-15' };

  test('passes a valid reading', () => {
    expect(validateReading(ok, opts)).toEqual({});
  });

  test('boundaries 40 and 600 are allowed', () => {
    expect(validateReading({ ...ok, value: '40' }, opts)).toEqual({});
    expect(validateReading({ ...ok, value: '600' }, opts)).toEqual({});
  });

  test('todayLocal formats as YYYY-MM-DD', () => {
    expect(todayLocal(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
