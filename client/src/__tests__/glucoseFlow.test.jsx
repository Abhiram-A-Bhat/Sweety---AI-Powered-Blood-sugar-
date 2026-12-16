import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { describeGlucose, latestGlucose } from '../lib/glucoseFlow';
import GlucoseFlow from '../components/GlucoseFlow';

afterEach(cleanup);

const fasting = (value) => ({ value, slot: 'morning_fasting', date: '2026-12-16' });
const lunch = (value) => ({ value, slot: 'after_lunch', date: '2026-12-16' });

describe('glucose visualization', () => {
  it.each([
    [fasting(69), 'low'], [fasting(70), 'below_target'], [fasting(79), 'below_target'],
    [fasting(80), 'in_target'], [fasting(130), 'in_target'], [fasting(131), 'high'],
    [lunch(69), 'low'], [lunch(70), 'in_target'], [lunch(179), 'in_target'], [lunch(180), 'high'],
  ])('uses the tracker status at each boundary (%j)', (reading, status) => {
    expect(describeGlucose(reading).status).toBe(status);
  });

  it('increases density with value and deepens the accent farther from either limit', () => {
    expect(describeGlucose(lunch(250)).particles).toBeGreaterThan(describeGlucose(lunch(120)).particles);
    expect(describeGlucose(lunch(250)).intensity).toBeGreaterThan(describeGlucose(lunch(181)).intensity);
    expect(describeGlucose(fasting(41)).intensity).toBeGreaterThan(describeGlucose(fasting(69)).intensity);
  });

  it('uses the latest actual reading by date and slot; an empty report has no reading', () => {
    expect(latestGlucose([])).toBeNull();
    expect(latestGlucose([lunch(210), fasting(80), { ...lunch(250), date: '2026-12-15' }])).toEqual(lunch(210));
    expect(describeGlucose(fasting(null))).toBeNull();
  });

  it('shows the reading and explains the boundary without relying on color', () => {
    const reading = lunch(180);
    render(<GlucoseFlow reading={reading} flow={describeGlucose(reading)} />);
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(screen.getByText('At the after-meal limit (180 mg/dL).')).toBeInTheDocument();
    expect(screen.getByText(/Illustration only/)).toBeInTheDocument();
  });
});
