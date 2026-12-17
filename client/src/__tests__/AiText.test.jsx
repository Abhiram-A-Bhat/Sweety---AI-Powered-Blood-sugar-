import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import AiText from '../components/AiText';

test('shows bold words and bullet lists without the markdown symbols', () => {
  const { container } = render(
    <AiText text={'Your week was **steady**.\n\n* Fasting: 124 mg/dl\n* After lunch: 184 mg/dl\n\n**Tip:** note your lunches.'} />,
  );
  expect(screen.getByText('steady').tagName).toBe('STRONG');
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Fasting: 124 mg/dl', 'After lunch: 184 mg/dl']);
  expect(container.textContent).not.toMatch(/\*/);
});

test('never turns text into HTML', () => {
  const { container } = render(<AiText text={'<img src=x onerror=alert(1)> hello'} />);
  expect(container.querySelector('img')).toBeNull();
  expect(container.textContent).toContain('<img src=x onerror=alert(1)> hello');
});
