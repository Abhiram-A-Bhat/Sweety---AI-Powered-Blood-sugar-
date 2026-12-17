import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import ReadingForm from '../components/ReadingForm';
import { ApiError } from '../lib/api';

const TODAY = '2026-10-15';

function setup(props = {}) {
  const onSubmit = props.onSubmit ?? vi.fn().mockResolvedValue(undefined);
  const user = userEvent.setup();
  render(<ReadingForm today={TODAY} onSubmit={onSubmit} {...props} />);
  return { user, onSubmit };
}

const valueInput = () => screen.getByLabelText('Glucose value');
const save = () => screen.getByRole('button', { name: 'Save reading' });

describe('ReadingForm', () => {
  test('saves a valid reading', async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByLabelText('After lunch'));
    await user.type(valueInput(), '142');
    await user.type(screen.getByLabelText(/Note/), 'rice for lunch');
    await user.click(save());

    expect(onSubmit).toHaveBeenCalledWith({ date: TODAY, slot: 'after_lunch', value: 142, note: 'rice for lunch' });
    expect(await screen.findByText('Reading saved.')).toBeInTheDocument();
    expect(valueInput()).toHaveValue(''); // ready for the next reading
  });

  test('a refused save clears the earlier "saved" message', async () => {
    // The slot comes from the day strip (a prop), as on the Today page.
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    const { rerender } = render(<ReadingForm today={TODAY} onSubmit={onSubmit} defaultSlot="after_lunch" />);
    await user.type(valueInput(), '142');
    await user.click(save());
    expect(await screen.findByText('Reading saved.')).toBeInTheDocument();
    rerender(<ReadingForm today={TODAY} onSubmit={onSubmit} defaultSlot="after_dinner" />);
    await user.click(save());
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    expect(screen.queryByText('Reading saved.')).not.toBeInTheDocument();
  });

  test('value is required', async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByLabelText('Morning (fasting)'));
    await user.click(save());
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    expect(valueInput()).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test.each(['39', '601', '120.5', 'abc'])('rejects %s with the range message', async (value) => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByLabelText('Morning (fasting)'));
    await user.type(valueInput(), value);
    await user.click(save());
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('date cannot be in the future', async () => {
    const { user, onSubmit } = setup({ defaultDate: '2026-10-16' });
    await user.click(screen.getByLabelText('After dinner'));
    await user.type(valueInput(), '150');
    await user.click(save());
    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('marks a taken slot and blocks a second reading in it', async () => {
    const existing = [{ id: 1, date: TODAY, slot: 'after_lunch', value: 130 }];
    const { user, onSubmit } = setup({ existing });
    expect(screen.getByText('Logged')).toBeInTheDocument();
    await user.click(screen.getByLabelText(/After lunch/));
    await user.type(valueInput(), '150');
    await user.click(save());
    expect(screen.getByText('You already have an After lunch reading for this date.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('blocks a fifth reading on a full day', async () => {
    const existing = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'].map((slot, i) => ({
      id: i + 1,
      date: TODAY,
      slot,
      value: 120,
    }));
    const { user, onSubmit } = setup({ existing });
    await user.click(screen.getByLabelText(/After dinner/));
    await user.type(valueInput(), '150');
    await user.click(save());
    expect(screen.getByText('You can add only 4 readings per day.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('ignores readings that belong to a different date', async () => {
    const existing = [{ id: 1, date: '2026-10-14', slot: 'after_lunch', value: 130 }];
    const { user, onSubmit } = setup({ existing });
    expect(screen.queryByText('Logged')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('After lunch'));
    await user.type(valueInput(), '150');
    await user.click(save());
    expect(onSubmit).toHaveBeenCalled();
  });

  test('starts from a draft when one is given', () => {
    setup({ draft: { date: TODAY, slot: 'after_lunch', value: 142 } });
    expect(valueInput()).toHaveValue('142');
    expect(screen.getByLabelText('After lunch')).toBeChecked();
  });

  test('shows the message the server sends back', async () => {
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiError(409, { error: { message: 'You already have an After lunch reading for this date.', field: 'slot' } }),
    );
    const { user } = setup({ onSubmit });
    await user.click(screen.getByLabelText('After lunch'));
    await user.type(valueInput(), '150');
    await user.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('You already have an After lunch reading for this date.');
  });

  test('edit mode starts with the saved values and allows the same slot', async () => {
    const initial = { id: 7, date: '2026-10-10', slot: 'after_lunch', value: 130, note: null };
    const existing = [initial];
    const { user, onSubmit } = setup({ initial, existing });
    expect(valueInput()).toHaveValue('130');
    await user.clear(valueInput());
    await user.type(valueInput(), '135');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit).toHaveBeenCalledWith({ date: '2026-10-10', slot: 'after_lunch', value: 135, note: null });
  });

  test('the error clears once the field is changed', async () => {
    const { user } = setup();
    await user.click(screen.getByLabelText('After lunch'));
    await user.click(save());
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    await user.type(valueInput(), '1');
    expect(screen.queryByText('Please enter a glucose value.')).not.toBeInTheDocument();
  });
});
