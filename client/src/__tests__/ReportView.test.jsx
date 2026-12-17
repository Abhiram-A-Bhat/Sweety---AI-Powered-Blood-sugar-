import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import ReportView from '../components/ReportView';

const base = {
  type: 'daily',
  title: 'Daily report',
  range: { start: '2026-10-15', end: '2026-10-15' },
  statusCounts: { low: 0, below_target: 0, in_target: 2, high: 1 },
  inTargetPercent: 66.7,
  slotAverages: [],
  series: [],
};

describe('ReportView', () => {
  test('shows highest, lowest, average to 1 decimal and count', () => {
    render(
      <ReportView
        report={{
          ...base,
          isEmpty: false,
          stats: { count: 3, highest: 162, lowest: 101, average: 134 },
          readings: [
            { id: 1, slot: 'morning_fasting', slotLabel: 'Morning (fasting)', value: 101, status: 'in_target' },
            { id: 2, slot: 'after_breakfast', slotLabel: 'After breakfast', value: 140, status: 'in_target' },
            { id: 3, slot: 'after_dinner', slotLabel: 'After dinner', value: 162, status: 'in_target' },
          ],
        }}
      />,
    );
    const stats = document.querySelector('dl.stats');
    expect(within(stats).getByText('134.0')).toBeInTheDocument();
    expect(within(stats).getByText('162')).toBeInTheDocument();
    expect(within(stats).getByText('101')).toBeInTheDocument();
    expect(within(stats).getByText('3')).toBeInTheDocument();

    // The daily report lists each reading with its slot, and missing slots.
    const table = screen.getByRole('table', { name: 'Readings on this day' });
    expect(within(table).getByText('After breakfast')).toBeInTheDocument();
    expect(within(table).getByText('140 mg/dl')).toBeInTheDocument();
    expect(within(table).getByText('Not logged')).toBeInTheDocument();
  });

  test('shows the estimated HbA1c with its caveat', () => {
    render(
      <ReportView
        report={{
          ...base,
          type: 'monthly',
          title: 'Monthly report',
          range: { start: '2026-09-01', end: '2026-09-30' },
          isEmpty: false,
          stats: { count: 12, highest: 154, lowest: 154, average: 154 },
          estimatedA1c: { percent: 7, readings: 12 },
          readings: [],
        }}
      />,
    );
    expect(screen.getByText('7.0%')).toBeInTheDocument();
    expect(screen.getByText(/A lab HbA1c test is the real measure/)).toBeInTheDocument();
  });

  test('shows a friendly empty state when there are no readings', () => {
    render(
      <ReportView
        report={{ ...base, isEmpty: true, stats: { count: 0, highest: null, lowest: null, average: null }, readings: [] }}
        emptyAction={<a href="/">Add a reading</a>}
      />,
    );
    expect(screen.getByText('No readings in this period yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a reading' })).toBeInTheDocument();
    expect(screen.queryByText('Highest')).not.toBeInTheDocument();
  });
});
