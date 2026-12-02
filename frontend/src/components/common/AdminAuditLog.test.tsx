// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AdminAuditLog, auditChanges } from './AdminAuditLog';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../services/adminAuditApi', () => ({ getAdminAudit: mocks.get }));
vi.mock('./CompanyPicker', () => ({ CompanyPicker: ({ onChange }: { onChange: (id: string, name: string) => void }) => <button onClick={() => onChange('alpha', 'Alpha')}>Chọn Alpha</button> }));
const entry = { id: 'audit-1', createdAt: '2026-12-02T03:00:00Z', companyName: 'Alpha', action: 'COMPANY_PLAN', targetId: 'alpha', actorName: 'Quản trị Hải', before: { plan: 'FREE' }, after: { plan: 'PLUS' }, reason: 'Nâng cấp' };
beforeEach(() => { mocks.get.mockReset(); mocks.get.mockResolvedValue({ data: [entry], total: 61, page: 1, limit: 20 }); });
afterEach(cleanup);
it('N1 renders before/after, reason and actor with no accordion', async () => {
  render(<AdminAuditLog refresh={0} />);
  expect(await screen.findByText('Gói: FREE → PLUS')).toBeTruthy();
  expect(screen.getByText('Quản trị Hải')).toBeTruthy();
  expect(screen.getByText('Nâng cấp')).toBeTruthy();
  expect(document.querySelector('details, summary')).toBeNull();
});
it('N1 combines all filters, paginates on the server and resets to defaults', async () => {
  render(<AdminAuditLog refresh={0} />);
  await screen.findByText('Gói: FREE → PLUS');
  fireEvent.click(screen.getByRole('button', { name: 'Chọn Alpha' }));
  fireEvent.change(screen.getByLabelText('Loại thay đổi'), { target: { value: 'TOKEN_ADJUST' } });
  fireEvent.change(screen.getByLabelText('Từ ngày nhật ký'), { target: { value: '2026-12-01' } });
  fireEvent.change(screen.getByLabelText('Đến ngày nhật ký'), { target: { value: '2026-12-02' } });
  fireEvent.change(screen.getByLabelText('Người thực hiện'), { target: { value: 'Hải' } });
  await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith({ page: 1, limit: 20, companyId: 'alpha', action: 'TOKEN_ADJUST', from: '2026-12-01', to: '2026-12-02', actor: 'Hải' }, expect.any(AbortSignal)));
  fireEvent.change(screen.getByLabelText('Số trang'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Đi' }));
  await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, limit: 20 }), expect.any(AbortSignal)));
  fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
  await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith({ page: 1, limit: 20 }, expect.any(AbortSignal)));
});
it('N1 formats numeric changes without exposing internal keys', () => {
  expect(auditChanges({ ...entry, before: { tokenLimit: 1000 }, after: { tokenLimit: 3000000 } })).toEqual(['Token mỗi tài khoản: 1.000 → 3.000.000']);
});
