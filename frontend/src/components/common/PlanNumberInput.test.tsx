// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PlanNumberInput } from './PlanNumberInput';
afterEach(cleanup);
it('formats thousands while allowing empty drafts and rejecting values below the plan minimum', () => {
  render(<PlanNumberInput label="Output" min={1024} max={32768} value={4096} onChange={vi.fn()} />);
  const input = screen.getByLabelText('Output') as HTMLInputElement;
  expect(input.value).toBe('4.096');
  fireEvent.focus(input);
  expect(input.value).toBe('4096');
  fireEvent.change(input, { target: { value: '' } });
  expect(input.value).toBe('');
  fireEvent.change(input, { target: { value: '02' } });
  expect(input.value).toBe('2');
  expect(input.checkValidity()).toBe(false);
  fireEvent.change(input, { target: { value: '2048' } });
  expect(input.checkValidity()).toBe(true);
  fireEvent.blur(input);
  expect(input.value).toBe('2.048');
});
