// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { AiCostNotice } from './AiCostNotice';
const mocks = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock('../../services/subscriptionApi', () => ({ billingApi: mocks }));
afterEach(cleanup);
it('A9 links an actually missing model price to configuration', async () => {
  mocks.info.mockResolvedValue({ status: 'MISSING', model: 'configured-model' });
  render(<MemoryRouter><AiCostNotice /></MemoryRouter>);
  expect(await screen.findByText(/Chưa có đơn giá cho model/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Cấu hình đơn giá AI' }).getAttribute('href')).toBe('/admin/plans?tab=prices');
});
it('A9 distinguishes missing token usage from missing prices in free mode', async () => {
  mocks.info.mockResolvedValue({ status: 'FREE', model: 'gemini-3.6-flash' });
  render(<MemoryRouter><AiCostNotice unknownCalls={2} missingTokens={2} /></MemoryRouter>);
  expect(await screen.findByText(/chi phí đang chờ đối soát/)).toBeTruthy();
  expect(screen.queryByText(/Chưa có đơn giá/)).toBeNull();
});
