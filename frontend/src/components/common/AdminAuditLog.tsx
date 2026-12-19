import { useEffect, useState } from 'react';
import { getAdminAudit, type AdminAuditEntry } from '../../services/adminAuditApi';
import { useDebouncedValue } from '../../shared/hooks/useDebouncedValue';
import { formatCurrency, formatNumber } from '../../shared/utils/format';
import { CompanyPicker } from './CompanyPicker';
import { Pagination } from './Pagination';
import { useIsMobileViewport } from '../../shared/hooks/useIsMobileViewport';

const actions = { COMPANY_PLAN: 'Gán / gia hạn gói', PLAN_CONFIG: 'Cấu hình gói', PRICE_VERSION: 'Đơn giá AI', TOKEN_ADJUST: 'Điều chỉnh token' };
const labels: Record<string, string> = { model: 'Model', plan: 'Gói', billingCycle: 'Thanh toán', startsAt: 'Bắt đầu', endsAt: 'Kết thúc', monthlyPriceVnd: 'Giá tháng', tokenLimit: 'Token mỗi tài khoản', cycleDays: 'Chu kỳ', maxCvPerCall: 'CV mỗi lần', maxOutputTokens: 'Token trả lời mỗi CV', inputUsd: 'Giá vào', outputUsd: 'Giá ra', adjustment: 'Tổng điều chỉnh đã ghi nhận' };
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
function valueLabel(key: string, value: unknown) {
  if (value == null) return 'Chưa ghi nhận';
  if (key === 'billingCycle') return value === 'YEARLY' ? 'Theo năm' : 'Theo tháng';
  if (key === 'startsAt' || key === 'endsAt') return typeof value === 'string' ? date(value) : 'Chưa ghi nhận';
  if (typeof value !== 'string' && typeof value !== 'number') return '—';
  if (key === 'monthlyPriceVnd') return formatCurrency(value);
  if (key === 'inputUsd' || key === 'outputUsd') return formatCurrency(value, 'USD');
  if (typeof value === 'number' || /^-?\d+(\.\d+)?$/.test(value)) return formatNumber(value);
  return value;
}
export function auditChanges(entry: AdminAuditEntry) {
  const before = record(entry.before);
  const after = record(entry.after);
  const normalizedBefore = { ...before, startsAt: before.startsAt ?? before.subscriptionStartedAt, endsAt: before.endsAt ?? before.subscriptionEndsAt };
  return Object.entries(after).flatMap(([key, value]) => labels[key] && value !== normalizedBefore[key as keyof typeof normalizedBefore]
    ? [`${labels[key]}: ${valueLabel(key, normalizedBefore[key as keyof typeof normalizedBefore])} → ${valueLabel(key, value)}`] : []);
}

export function AdminAuditLog({ refresh, scope = 'all', companyId }: { refresh: number; scope?: 'all' | 'system' | 'company'; companyId?: string }) {
  const isMobile = useIsMobileViewport();
  const [filters, setFilters] = useState({ companyId: '', action: '', from: '', to: '', actor: '' });
  const [companyName, setCompanyName] = useState('');
  const actor = useDebouncedValue(filters.actor);
  const [page, setPage] = useState(1);
  const [entries, setEntries] = useState<AdminAuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const invalidDates = Boolean(filters.from && filters.to && filters.from > filters.to);
  useEffect(() => {
    if (invalidDates) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError('');
    void getAdminAudit({ page, limit: 20, ...(scope === 'all' ? {} : { scope }), ...((companyId || filters.companyId) ? { companyId: companyId || filters.companyId } : {}), ...(filters.action ? { action: filters.action } : {}), ...(filters.from ? { from: filters.from } : {}), ...(filters.to ? { to: filters.to } : {}), ...(actor ? { actor } : {}) }, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setEntries(result.data); setTotal(result.total); } })
      .catch(() => { if (!controller.signal.aborted) setError('Không thể tải nhật ký thay đổi.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, refresh, scope, companyId, filters.companyId, filters.action, filters.from, filters.to, actor, invalidDates, retry]);
  const change = (key: keyof typeof filters, value: string) => { setFilters((current) => ({ ...current, [key]: value })); setPage(1); };
  const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2';
  return <section aria-label="Nhật ký thay đổi" className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
    <h2 className="text-lg font-bold">{scope === 'company' ? 'Lịch sử thay đổi gói của doanh nghiệp' : scope === 'system' ? 'Nhật ký bảng giá hệ thống' : 'Nhật ký thay đổi'}</h2>
    <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {scope === 'all' && !companyId && <CompanyPicker label="Công ty trong nhật ký" value={filters.companyId} selectedName={companyName} onChange={(id, name) => { change('companyId', id); setCompanyName(name); }} />}
      <label className="text-sm font-medium">Loại thay đổi<select aria-label="Loại thay đổi" value={filters.action} onChange={(event) => change('action', event.target.value)} className={field}><option value="">Tất cả loại thay đổi</option>{Object.entries(actions).filter(([key]) => scope === 'system' ? key === 'PLAN_CONFIG' || key === 'PRICE_VERSION' : scope === 'company' ? key === 'COMPANY_PLAN' || key === 'TOKEN_ADJUST' : true).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="text-sm font-medium">Người thực hiện<input aria-label="Người thực hiện" placeholder="Tìm theo tên người thực hiện" value={filters.actor} onChange={(event) => change('actor', event.target.value)} className={field} /></label>
      <label className="text-sm font-medium">Từ ngày<input aria-label="Từ ngày nhật ký" type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => change('from', event.target.value)} className={field} /></label>
      <label className="text-sm font-medium">Đến ngày<input aria-label="Đến ngày nhật ký" type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => change('to', event.target.value)} className={field} /></label>
      <button type="button" onClick={() => { setFilters({ companyId: '', action: '', from: '', to: '', actor: '' }); setCompanyName(''); setPage(1); }} className="min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Xóa lọc</button>
    </div>
    <p className="text-xs text-slate-500">Mới nhất trước · Giờ Việt Nam · {formatNumber(total)} thay đổi · 20 dòng mỗi trang. Giá trị trước chưa được lưu được ghi “Chưa ghi nhận”.</p>
    <div className="min-h-5 text-sm">{loading && <p role="status" className="text-slate-500">Đang tải nhật ký…</p>}{invalidDates && <p role="alert" className="text-red-700">Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.</p>}{error && <p role="alert" className="text-red-700">{error} <button onClick={() => setRetry((current) => current + 1)} className="underline">Thử lại</button></p>}</div>
    {isMobile ? (
      <div className="space-y-3" aria-label="Bảng nhật ký thay đổi" aria-busy={loading}>
        {entries.map((entry) => (
          <article key={entry.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{actions[entry.action as keyof typeof actions] ?? 'Thay đổi khác'}{['FREE', 'PLUS'].includes(entry.targetId) ? ` · ${entry.targetId}` : ''}</span>
              <time dateTime={entry.createdAt} className="text-xs text-slate-500">{date(entry.createdAt)}</time>
            </div>
            <p className="text-xs font-medium text-blue-700">{entry.companyName || (entry.companyId ? 'Doanh nghiệp đã xóa' : 'Toàn hệ thống')}</p>
            <p className="text-xs leading-5 text-slate-700">{auditChanges(entry).join('; ') || 'Không có chi tiết thay đổi được lưu.'}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-xs text-slate-500">
              <span className="break-words">{entry.actorId === 'SYSTEM_MIGRATION' ? 'Thiết lập dữ liệu hệ thống' : entry.reason}</span>
              <span className="font-medium text-slate-700">{entry.actorName || (entry.actorId === 'SYSTEM_MIGRATION' ? 'Hệ thống' : 'Quản trị viên')}</span>
            </div>
          </article>
        ))}
        {!loading && !error && !invalidDates && entries.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Chưa có thay đổi phù hợp.</p>}
      </div>
    ) : (
      <div className="overflow-x-auto"><table aria-label="Bảng nhật ký thay đổi" aria-busy={loading} className="w-full min-w-[1100px] text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr>{['Thời gian (VN)', 'Công ty', 'Loại thay đổi', 'Nội dung trước → sau', 'Lý do', 'Người thực hiện'].map((heading) => <th key={heading} className="px-3 py-3">{heading}</th>)}</tr></thead><tbody>{entries.map((entry) => <tr key={entry.id} className="border-t border-slate-100 align-top"><td className="whitespace-nowrap px-3 py-3"><time dateTime={entry.createdAt}>{date(entry.createdAt)}</time></td><td className="px-3 py-3 font-medium">{entry.companyName || (entry.companyId ? 'Doanh nghiệp đã xóa' : 'Toàn hệ thống')}</td><td className="px-3 py-3 font-medium">{actions[entry.action as keyof typeof actions] ?? 'Thay đổi khác'}{['FREE', 'PLUS'].includes(entry.targetId) ? ` · ${entry.targetId}` : ''}</td><td className="max-w-md px-3 py-3 leading-6">{auditChanges(entry).join('; ') || 'Không có chi tiết thay đổi được lưu.'}</td><td className="max-w-xs break-words px-3 py-3 text-slate-600">{entry.actorId === 'SYSTEM_MIGRATION' ? 'Thiết lập dữ liệu hệ thống' : entry.reason}</td><td className="px-3 py-3">{entry.actorName || (entry.actorId === 'SYSTEM_MIGRATION' ? 'Hệ thống' : 'Quản trị viên')}</td></tr>)}{!loading && !error && !invalidDates && entries.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate-500">Chưa có thay đổi phù hợp.</td></tr>}</tbody></table></div>
    )}
    <Pagination page={page} pageSize={20} total={total} onChange={setPage} label="Phân trang lịch sử thay đổi" allowPageInput />
  </section>;
}
