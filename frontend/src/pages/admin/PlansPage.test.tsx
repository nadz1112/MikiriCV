// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { PlansPage } from './PlansPage';
vi.mock('../../services/subscriptionApi', () => ({ updateSubscription: vi.fn(), billingApi: {
  plans: async () => [], company: async () => ({ accounts: [] }), info: async () => ({ model: 'gemini-3.6-flash', billingMode: 'FREE', status: 'FREE' }),
  prices: async () => [{ id: 'version-1', model: 'gemini-3.6-flash', inputUsd: '0.15', outputUsd: '0.6', createdAt: '2026-12-01T00:00:00Z' }],
} }));
vi.mock('../../services/api', () => ({ api: { get: async () => ({ data: { data: [], total: 0 } }) } }));
vi.mock('../../services/adminDashboardApi', () => ({ getAdminDashboard: async () => ({ ai: { calls: 0, daily: [] }, enterprises: [{ id: 'alpha', companyName: 'Alpha', jobCount: 1, candidateCount: 2, matchCount: 3, hrCount: 0, members: [], inputTokens: 0, outputTokens: 0, calls: 0 }] }) }));
afterEach(cleanup);
it('A10 provides four independent admin management tabs', async () => {
  render(<MemoryRouter initialEntries={['/admin/plans']}><PlansPage /></MemoryRouter>);
  expect(screen.getAllByRole('tab')).toHaveLength(4);
  expect(screen.getByRole('tab', { name: 'Cấu hình gói' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByRole('tab', { name: 'Công ty' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Alpha' }));
  expect(screen.getByRole('dialog', { name: 'Alpha' })).toBeTruthy();
  expect(screen.getByRole('table')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Đóng ngăn công ty' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('A10 opens pricing from a deep link and lists actual price versions', async () => {
  render(<MemoryRouter initialEntries={['/admin/plans?tab=prices']}><PlansPage /></MemoryRouter>);
  expect(await screen.findByRole('cell', { name: '0,15 USD' })).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Đơn giá AI' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.queryByRole('button', { name: 'Lưu đơn giá trả phí' })).toBeNull();
});
