// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { dashboardDates } from './dashboardDates';
import { AdminDashboardPage } from './DashboardPage';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
const fixture = { overview: { activeUsers: 0, lockedUsers: 0 }, ai: { inputTokens: 0, outputTokens: 0, actualCostUsd: '0', calls: 0, daily: [] }, enterprises: [] };
vi.mock('../../services/adminDashboardApi', () => ({ getAdminDashboard: mocks.get }));
mocks.get.mockResolvedValue(fixture);
afterEach(cleanup);
it('shows overview without company configuration forms', async () => {
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  expect(await screen.findByText('Top doanh nghiệp sử dụng token')).toBeTruthy();
  expect(screen.queryByText('HR đang hoạt động')).toBeNull();
  expect(screen.queryByRole('region', { name: 'Quản lý gói và token' })).toBeNull();
});

it('A7 resets every filter to the inclusive seven-day Vietnam range', async () => {
  mocks.get.mockResolvedValue(fixture);
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  await screen.findByText('Top doanh nghiệp sử dụng token');
  fireEvent.change(screen.getByLabelText('Khoảng thời gian AI'), { target: { value: '30d' } });
  fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-01-01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
  await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith('7d', expect.any(AbortSignal), undefined, undefined));
  expect((screen.getByLabelText('Từ ngày') as HTMLInputElement).value).toBe(dashboardDates().from);
  expect((screen.getByLabelText('Đến ngày') as HTMLInputElement).value).toBe(dashboardDates().to);
});
it('A7 uses the Vietnam calendar near UTC midnight', () => {
  expect(dashboardDates(7, new Date('2026-12-01T18:00:00Z'))).toEqual({ from: '2026-11-26', to: '2026-12-02' });
});
