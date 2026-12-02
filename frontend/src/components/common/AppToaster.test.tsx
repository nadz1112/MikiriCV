// @vitest-environment jsdom
import toast from 'react-hot-toast';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppToaster } from './AppToaster';
beforeEach(() => { vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn() }))); });
afterEach(() => { cleanup(); toast.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('A13 renders accessible, dismissible admin errors that stay available for reading', () => {
  vi.useFakeTimers();
  render(<AppToaster admin />);
  act(() => { toast.error('Không thể lưu cấu hình'); });
  expect(screen.getByRole('alert').getAttribute('aria-live')).toBe('assertive');
  act(() => { vi.advanceTimersByTime(10000); });
  expect(screen.getByText('Không thể lưu cấu hình')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
  act(() => { vi.advanceTimersByTime(1500); });
  expect(screen.queryByText('Không thể lưu cấu hình')).toBeNull();
});
it('A13 preserves the HR auto-dismiss duration with the same toast API', () => {
  vi.useFakeTimers();
  render(<AppToaster />);
  act(() => { toast.success('Đã lưu'); });
  expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite');
  act(() => { vi.advanceTimersByTime(3500); });
  act(() => { vi.advanceTimersByTime(1500); });
  expect(screen.queryByText('Đã lưu')).toBeNull();
});
