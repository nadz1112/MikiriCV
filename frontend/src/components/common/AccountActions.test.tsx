// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AccountActions } from './AccountActions';
afterEach(cleanup);
it.each([true, false])('A12 disables the inapplicable action for active=%s', (active) => {
  const toggle = vi.fn();
  render(<AccountActions name="HR" active={active} onEdit={vi.fn()} onToggle={toggle} onReset={vi.fn()} onDelete={vi.fn()} />);
  const disabled = screen.getByRole('button', { name: active ? 'Mở khóa' : 'Khóa' }) as HTMLButtonElement;
  expect(disabled.disabled).toBe(true);
  expect(disabled.title).toBe(active ? 'Tài khoản đang hoạt động' : 'Tài khoản đang khóa');
  fireEvent.click(disabled);
  expect(toggle).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: active ? 'Khóa' : 'Mở khóa' }));
  expect(toggle).toHaveBeenCalledTimes(1);
});
