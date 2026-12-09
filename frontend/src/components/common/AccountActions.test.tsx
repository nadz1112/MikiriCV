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
  expect(disabled.title).toBe(active ? 'Tài khoản đang hoạt động' : 'Tài khoản đã bị khóa');
  expect(disabled.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(disabled);
  expect(toggle).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: active ? 'Khóa' : 'Mở khóa' }));
  expect(toggle).toHaveBeenCalledTimes(1);
});
it('N3 updates disabled actions after refreshed account data changes', () => {
  const props = { name: 'HR', onEdit: vi.fn(), onToggle: vi.fn(), onReset: vi.fn(), onDelete: vi.fn() };
  const { rerender } = render(<AccountActions {...props} active />);
  rerender(<AccountActions {...props} active={false} />);
  expect((screen.getByRole('button', { name: 'Khóa' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Mở khóa' }) as HTMLButtonElement).disabled).toBe(false);
});
