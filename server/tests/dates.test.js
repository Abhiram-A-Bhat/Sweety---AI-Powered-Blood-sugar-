const {
  isValidDateString,
  firstOfMonth,
  lastOfMonth,
  previousMonthRange,
  addDays,
  eachDay,
  todayInZone,
} = require('../src/utils/dates');

describe('date helpers', () => {
  test('validates real calendar dates only', () => {
    expect(isValidDateString('2026-10-15')).toBe(true);
    expect(isValidDateString('2024-02-29')).toBe(true); // leap year
    expect(isValidDateString('2026-02-29')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('15-10-2026')).toBe(false);
    expect(isValidDateString(20261015)).toBe(false);
  });

  test('month-to-date starts on the 1st of the selected month', () => {
    expect(firstOfMonth('2026-10-15')).toBe('2026-10-01');
  });

  test('monthly report covers the whole previous month (example from the brief)', () => {
    expect(previousMonthRange('2026-10-15')).toEqual({ start: '2026-09-01', end: '2026-09-30' });
  });

  test('previous month handles January and February', () => {
    expect(previousMonthRange('2027-01-10')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(previousMonthRange('2024-03-31')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
  });

  test('lastOfMonth, addDays and eachDay', () => {
    expect(lastOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(eachDay('2026-10-30', '2026-11-02')).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']);
  });

  test("today depends on the app time zone", () => {
    const now = new Date('2026-10-15T20:00:00Z'); // already 16 Oct in India
    expect(todayInZone('Asia/Kolkata', now)).toBe('2026-10-16');
    expect(todayInZone('UTC', now)).toBe('2026-10-15');
  });
});
