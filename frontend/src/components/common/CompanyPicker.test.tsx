// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CompanyPicker } from './CompanyPicker';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../services/adminCompanyApi', () => ({ getAdminCompanies: mocks.get }));
afterEach(cleanup);
beforeEach(() => { mocks.get.mockReset(); });
it('N2 loads only seven recent choices on demand and searches outside that group', async () => {
  mocks.get.mockImplementation(async (query: { search: string }) => ({ data: query.search ? [{ id: 'outside', name: 'Outside recent seven' }] : Array.from({ length: 7 }, (_, index) => ({ id: String(index), name: `Recent ${index}` })), total: query.search ? 1 : 60, totalCompanies: 60, limit: query.search ? 20 : 7, compact: !query.search }));
  const change = vi.fn();
  render(<CompanyPicker label="Công ty" value="" onChange={change} />);
  expect(mocks.get).not.toHaveBeenCalled();
  const input = screen.getByRole('combobox');
  fireEvent.focus(input);
  expect(await screen.findAllByRole('option')).toHaveLength(7);
  fireEvent.change(input, { target: { value: 'Outside' } });
  const option = await screen.findByRole('option', { name: 'Outside recent seven' });
  fireEvent.click(within(option).getByRole('button'));
  expect(change).toHaveBeenCalledWith('outside', 'Outside recent seven');
});
it('N2 opens the complete server-paginated directory rather than loading all rows', async () => {
  mocks.get.mockResolvedValue({ data: [{ id: 'a', name: 'Alpha' }], total: 60, totalCompanies: 60, limit: 20, compact: false });
  render(<CompanyPicker label="Công ty" value="" onChange={vi.fn()} />);
  fireEvent.focus(screen.getByRole('combobox'));
  fireEvent.click(await screen.findByRole('button', { name: 'Xem tất cả' }));
  const pagination = await screen.findByRole('navigation', { name: 'Phân trang chọn công ty' });
  fireEvent.click(within(pagination).getByRole('button', { name: 'Sau' }));
  await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, view: 'all' }), expect.any(AbortSignal)));
});
