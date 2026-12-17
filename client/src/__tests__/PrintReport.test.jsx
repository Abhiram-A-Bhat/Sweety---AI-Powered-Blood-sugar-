import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import ReportsPanel from '../components/ReportsPanel';

const report = {
  type: 'daily',
  title: 'Daily report',
  selectedDate: '2026-10-15',
  range: { start: '2026-10-15', end: '2026-10-15' },
  isEmpty: false,
  stats: { count: 1, highest: 120, lowest: 120, average: 120 },
  estimatedA1c: null,
  statusCounts: { low: 0, below_target: 0, in_target: 1, high: 0 },
  inTargetPercent: 100,
  slotAverages: [],
  series: [],
  readings: [{ id: 1, slot: 'morning_fasting', slotLabel: 'Morning (fasting)', value: 120, status: 'in_target' }],
};

afterEach(() => vi.restoreAllMocks());

test('prints the report with whose report it is', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  const user = userEvent.setup();
  render(<ReportsPanel load={vi.fn().mockResolvedValue({ report })} today="2026-10-15" printTitle="Sweety report for Asha" />);
  expect(await screen.findByText('Daily report')).toBeInTheDocument();
  expect(screen.getByText('Sweety report for Asha')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
  expect(print).toHaveBeenCalledTimes(1);
});
