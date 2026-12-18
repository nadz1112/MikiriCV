// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { dashboardDates } from './dashboardDates';
import { AdminDashboardPage } from './DashboardPage';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../services/subscriptionApi', () => ({ billingApi: { info: async () => ({ status: 'FREE' }) } }));
const fixture = { overview: { activeUsers: 0, lockedUsers: 0 }, ai: { inputTokens: 0, outputTokens: 0, actualCostUsd: '0', calls: 0, daily: [] }, enterprises: [] };
vi.mock('../../services/adminDashboardApi', () => ({ getAdminDashboard: mocks.get }));
mocks.get.mockResolvedValue(fixture);
afterEach(cleanup);
it('shows overview without company configuration forms', async () => {
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  expect(await screen.findByText('Top 5 doanh nghiệp sử dụng token')).toBeTruthy();
  expect(screen.queryByText('HR đang hoạt động')).toBeNull();
  expect(screen.queryByRole('region', { name: 'Quản lý gói và token' })).toBeNull();
});

it('A7 resets every filter to the inclusive seven-day Vietnam range', async () => {
  mocks.get.mockResolvedValue(fixture);
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  await screen.findByText('Top 5 doanh nghiệp sử dụng token');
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

it('A6 shows only the five largest companies by token usage', async () => {
  mocks.get.mockResolvedValue({ ...fixture, enterprises: Array.from({ length: 8 }, (_, index) => ({ id: String(index), companyName: `Company ${index}`, inputTokens: index * 1000, outputTokens: 0, thinkingTokens: 0 })) });
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  const top = await screen.findByRole('region', { name: 'Top 5 token' });
  expect(within(top).getAllByRole('link')).toHaveLength(6);
  expect(within(top).getAllByRole('link')[0].textContent).toContain('Company 7');
  expect(within(top).queryByText('Company 2')).toBeNull();
});

it('A15 renders all six overview metrics in one responsive row', async () => {
  mocks.get.mockResolvedValue({ ...fixture, overview: { totalUsers: 1500, activeUsers: 1200, lockedUsers: 300, totalJobs: 2000, totalCandidates: 30000, totalMatches: 4000 } });
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  const overview = await screen.findByRole('region', { name: 'Tổng quan quản trị' });
  expect(overview.children).toHaveLength(6);
  expect(overview.className).toContain('lg:grid-cols-6');
  expect(overview.className).toContain('overflow-x-auto');
  expect(within(overview).getByText('30.000')).toBeTruthy();
});

it('explains why a ranking has fewer than five entries when fewer companies qualify', async () => {
  mocks.get.mockResolvedValue({ ...fixture, enterprises: Array.from({ length: 4 }, (_, index) => ({ id: String(index), companyName: `Company ${index}`, inputTokens: index * 1000, outputTokens: 0, thinkingTokens: 0 })) });
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  expect(await screen.findByText('Có 4 doanh nghiệp phù hợp; bảng xếp hạng hiển thị tối đa 5.')).toBeTruthy();
  expect(within(screen.getByRole('region', { name: 'Top 5 token' })).getAllByRole('link')).toHaveLength(5);
});

it('renders expiring companies from expiringCompanies even outside top enterprises', async () => {
  const inThreeDays = new Date(Date.now() + 3 * 86_400_000).toISOString();
  mocks.get.mockResolvedValue({
    ...fixture,
    enterprises: [],
    expiringCompanies: [{ id: 'edu-1', companyName: 'EduSpring Academy', plan: 'PLUS', endsAt: inThreeDays }],
  });
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  expect(await screen.findByText(/EduSpring Academy/)).toBeTruthy();
  expect(screen.queryByText('Không có gói hết hạn trong 7 ngày tới.')).toBeNull();
});
