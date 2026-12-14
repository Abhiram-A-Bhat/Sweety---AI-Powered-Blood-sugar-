const { validateReadingInput, MESSAGES } = require('../src/utils/readingValidation');
const { classify } = require('../src/utils/slots');

const today = '2026-10-15';
const valid = { date: '2026-10-15', slot: 'after_lunch', value: 140 };
const check = (body, opts) => validateReadingInput(body, { today, ...opts });

test('a null note clears it, a missing note leaves it alone', () => {
  expect(validateReadingInput({ note: null }, { partial: true }).value).toEqual({ note: null });
  expect(validateReadingInput({}, { partial: true }).value).toEqual({});
});

test('a note that is not text gets its own message', () => {
  expect(validateReadingInput({ note: 42 }, { partial: true }).errors.note).toBe(MESSAGES.noteNotText);
  expect(validateReadingInput({ note: 'x'.repeat(501) }, { partial: true }).errors.note).toBe(MESSAGES.noteTooLong);
});

test('a value that is not a number or text is refused', () => {
  const { errors } = validateReadingInput({ value: ['120'] }, { partial: true });
  expect(errors.value).toBe(MESSAGES.valueRange);
});

describe('reading validation rules', () => {
  test('accepts a valid reading', () => {
    expect(check(valid)).toEqual({ errors: {}, value: valid });
  });

  test.each([undefined, null, '', '   '])('value %p is required', (value) => {
    expect(check({ ...valid, value }).errors.value).toBe('Please enter a glucose value.');
  });

  test.each([39, 601, 0, -5, 120.5, '12a', 'abc', true])('value %p is out of range or not whole', (value) => {
    expect(check({ ...valid, value }).errors.value).toBe('Value must be between 40 and 600 mg/dl.');
  });

  test.each([40, 600, '95'])('value %p at or within limits is accepted', (value) => {
    expect(check({ ...valid, value }).errors.value).toBeUndefined();
  });

  test('date cannot be in the future', () => {
    expect(check({ ...valid, date: '2026-10-16' }).errors.date).toBe('Date cannot be in the future.');
  });

  test('date and slot must be valid', () => {
    expect(check({ ...valid, date: '2026-02-30' }).errors.date).toBe(MESSAGES.dateInvalid);
    expect(check({ ...valid, date: '' }).errors.date).toBe(MESSAGES.dateRequired);
    expect(check({ ...valid, slot: 'midnight' }).errors.slot).toBe(MESSAGES.slotInvalid);
    expect(check({ ...valid, slot: undefined }).errors.slot).toBe(MESSAGES.slotRequired);
  });

  test('partial updates only check the fields sent', () => {
    expect(check({ value: 100 }, { partial: true })).toEqual({ errors: {}, value: { value: 100 } });
  });

  test('slot message uses the right article', () => {
    expect(MESSAGES.slotTaken('After lunch')).toBe('You already have an After lunch reading for this date.');
    expect(MESSAGES.slotTaken('Morning (fasting)')).toBe('You already have a Morning (fasting) reading for this date.');
  });
});

describe('glucose status', () => {
  test('uses fasting and after-meal targets', () => {
    expect(classify(65, 'morning_fasting')).toBe('low');
    expect(classify(75, 'morning_fasting')).toBe('below_target');
    expect(classify(110, 'morning_fasting')).toBe('in_target');
    expect(classify(150, 'morning_fasting')).toBe('high');
    expect(classify(150, 'after_lunch')).toBe('in_target');
    expect(classify(200, 'after_lunch')).toBe('high');
  });
});
