// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';
afterEach(cleanup);
it('A13 supports keyboard dismissal and a clear cancel action', () => {
  const cancel = vi.fn();
  render(<ConfirmDialog title="Xác nhận" description="Nội dung" confirmText="Lưu" onConfirm={vi.fn()} onCancel={cancel} />);
  const dialog = screen.getByRole('alertdialog', { name: 'Xác nhận' });
  expect(dialog.getAttribute('aria-live')).toBe('assertive');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(cancel).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
  expect(cancel).toHaveBeenCalledTimes(2);
});
