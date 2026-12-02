// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination';
afterEach(cleanup);

it('A3 jumps on Enter and rejects blank, fractional and out-of-range pages', () => {
  const change = vi.fn();
  render(<Pagination page={1} total={25} onChange={change} label="Tài khoản" allowPageInput />);
  const input = screen.getByLabelText('Số trang');
  for (const value of ['', '0', '4', '1.5', '-1', 'abc']) {
    fireEvent.change(input, { target: { value } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByRole('alert')).toBeTruthy();
  }
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '3' } });
  fireEvent.submit(input.closest('form')!);
  expect(change).toHaveBeenCalledExactlyOnceWith(3);
  expect(screen.queryByRole('alert')).toBeNull();
});
it('A3 keeps the existing pagination behavior unless the admin opts in', () => {
  render(<Pagination page={1} total={4} onChange={vi.fn()} label="Cũ" />);
  expect(screen.queryByRole('navigation')).toBeNull();
});
