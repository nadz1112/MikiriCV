import toast from 'react-hot-toast';
import { formatNumber } from '../../shared/utils/format';
import { Pagination } from './Pagination';
import { useEffect, useRef, useState } from 'react';
import { billingApi, updateSubscription, type ServicePlan, type Subscription } from '../../services/subscriptionApi';
import { CompanyTokenPanel } from './TokenPanels';
import { api } from '../../services/api';
import { AiBillingPanel, PlanPriceCalculator } from './AiBillingPanel';
import { PlanNumberInput } from './PlanNumberInput';


export const tokenDate = (date?: string | null) => date ? new Date(date).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Không giới hạn';
const localDateInput = (value?: string | null) => value ? new Date(new Date(value).getTime() + 7 * 3600000).toISOString().slice(0, 10) : '';
const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function TokenProgress({ used, limit, label = 'Tiến độ sử dụng token' }: { used: number; limit: number; label?: string }) {
  const percent = limit > 0 ? used / limit * 100 : 0;
  return <div className="mt-2 min-w-32"><div className="mb-1 flex justify-between gap-3 text-xs text-slate-600"><span>{limit > 0 ? `${formatNumber(percent, { maximumFractionDigits: 1 })}%` : 'Chưa có hạn mức'}</span></div><div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent)} aria-valuetext={limit > 0 ? `${formatNumber(used)} / ${formatNumber(limit)} token (${formatNumber(percent, { maximumFractionDigits: 1 })}%)` : 'Chưa có hạn mức'} className="h-2 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${percent >= 100 ? 'bg-red-500' : percent >= 80 ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, percent)}%` }} /></div></div>;
}

export function SystemServiceSettings({ onUpdated, plansOnly = false }: { onUpdated?: () => void; plansOnly?: boolean }) {
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [open, setOpen] = useState(true);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    billingApi.plans().then((value) => { if (!cancelled) { setPlans(value); setError(''); } }).catch(() => { if (!cancelled) setError('Không thể tải cấu hình gói.'); });
    return () => { cancelled = true; };
  }, [refresh]);
  return <section aria-label="Cấu hình dịch vụ toàn hệ thống" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-bold">Cấu hình dịch vụ & Bảng giá hệ thống</h2><p className="mt-1 text-sm text-slate-500">Áp dụng toàn hệ thống · Độc lập với gói của từng doanh nghiệp.</p></div><div className="flex flex-wrap gap-2"><button aria-expanded={history} aria-controls="system-price-history" onClick={() => setHistory(!history)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-blue-600">Lịch sử thay đổi đơn giá</button><button aria-expanded={open} aria-controls="system-service-settings" onClick={() => setOpen(!open)} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold">{open ? 'Thu gọn' : 'Mở rộng'}</button></div></div>
    <div id="system-price-history" hidden={!history} className="mt-4">{history && <BillingAuditPanel refresh={refresh} scope="system" initiallyOpen />}</div>
    <div id="system-service-settings" hidden={!open}>
      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error} <button onClick={() => setRefresh((v) => v + 1)} className="underline">Thử tải cấu hình</button></p>}
      {!plans.length && !error && <p className="mt-4 text-sm text-slate-500">Đang tải cấu hình gói…</p>}
      <div className="mt-5 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">{plans.map((config) => <PlanEditor key={`${config.name}:${config.version}`} plan={config} onSaved={() => { setRefresh((v) => v + 1); onUpdated?.(); }} />)}</div>
      {!plansOnly && <div className="mt-5"><AiBillingPanel onSaved={() => setRefresh((v) => v + 1)} /></div>}
    </div>
  </section>;
}

export function expectedPlanEnd(plan: 'FREE' | 'PLUS', cycle: 'MONTHLY' | 'YEARLY', date: string) {
  if (plan === 'FREE' || !date) return null;
  const start = new Date(`${date}T00:00:00Z`);
  const day = start.getUTCDate();
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() + (cycle === 'YEARLY' ? 12 : 1));
  const last = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  start.setUTCDate(Math.min(day, last));
  return start.toISOString().slice(0, 10);
}

export function SubscriptionPlans({ subscription, admin = false, onUpdated, view = 'all', tokenUsage }: { subscription?: Subscription; admin?: boolean; onUpdated?: () => void; view?: 'all' | 'plan' | 'accounts'; tokenUsage?: { used: number; limit: number } }) {
  const [plan, setPlan] = useState<'FREE' | 'PLUS'>('FREE');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [startsAt, setStartsAt] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const receipt = useRef({ signature: '', key: '' });
  useEffect(() => {
    setPlan(subscription?.name ?? 'FREE'); setBillingCycle(subscription?.billingCycle ?? 'MONTHLY');
    setStartsAt(localDateInput(subscription?.startsAt)); setReason(''); setError('');
  }, [subscription?.companyId, subscription?.name, subscription?.billingCycle, subscription?.startsAt, subscription?.endsAt]);
  const changed = plan !== subscription?.name || billingCycle !== subscription?.billingCycle || startsAt !== localDateInput(subscription?.startsAt);
  const end = expectedPlanEnd(plan, billingCycle, startsAt || localDateInput(new Date().toISOString()));
  const days = subscription?.endsAt ? Math.max(0, Math.ceil((new Date(subscription.endsAt).getTime() - Date.now()) / 86400000)) : null;
  const future = subscription?.startsAt && new Date(subscription.startsAt).getTime() > Date.now();
  const expired = days === 0;
  const expiring = days !== null && days > 0 && days <= 7;
  const save = async () => {
    if (!subscription || saving || !changed || reason.trim().length < 3) return;
    const signature = JSON.stringify([subscription.companyId, plan, billingCycle, startsAt, reason]);
    if (receipt.current.signature !== signature) receipt.current = { signature, key: crypto.randomUUID() };
    setSaving(true); setError('');
    try {
      await updateSubscription(subscription.companyId, plan, billingCycle, null, reason, receipt.current.key, startsAt ? new Date(`${startsAt}T00:00:00+07:00`).toISOString() : undefined);
      setRefresh((v) => v + 1); toast.success('Đã cập nhật gói doanh nghiệp.'); onUpdated?.();
    } catch { setError('Không thể đổi gói. Kiểm tra ngày bắt đầu và thử lại.'); }
    finally { setSaving(false); }
  };
  if (admin) return <section aria-label="Quản lý gói và token" className="mt-5 space-y-5">
    {subscription ? <>
      {view !== 'accounts' && <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-slate-600">Gói hiện tại</p><h3 className="mt-1 text-2xl font-bold text-blue-700">{subscription.name}</h3></div><span className={`rounded-full px-3 py-1 text-sm font-semibold ${future ? 'bg-blue-100 text-blue-800' : expired ? 'bg-red-100 text-red-800' : expiring ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{future ? 'Chưa có hiệu lực' : expired ? 'Đã hết hạn' : expiring ? 'Sắp hết hạn' : 'Đang hiệu lực'}</span></div><div className="mt-5 grid gap-4 sm:grid-cols-3"><div><p className="text-sm text-slate-600">Hạn mức mỗi HR</p><p className="mt-1 font-semibold">{formatNumber(subscription.tokenLimit)} token</p><p className="text-xs text-slate-500">Mỗi {subscription.cycleDays} ngày</p></div><div><p className="text-sm text-slate-600">Thời hạn gói</p><p className="mt-1 font-semibold">{days === null ? 'Không giới hạn' : `Còn ${days} ngày`}</p><p className="text-xs text-slate-500">{tokenDate(subscription.endsAt)}</p></div><div><p className="text-sm text-slate-600">Token trong chu kỳ hiện tại</p>{tokenUsage ? <><p className="mt-1 font-semibold">{formatNumber(tokenUsage.used)} / {formatNumber(tokenUsage.limit)}</p><TokenProgress {...tokenUsage} /><p className="mt-1 text-xs text-slate-500">Tổng các tài khoản HR</p></> : <p className="mt-1 text-sm text-slate-500">Chưa có dữ liệu chu kỳ.</p>}</div></div></div>}
      {view !== 'accounts' && <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="rounded-xl border border-slate-200 bg-slate-50 p-5"><h3 className="font-bold">Cập nhật / Gia hạn gói dịch vụ</h3><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Gói doanh nghiệp<select aria-label="Gói doanh nghiệp" className={field} value={plan} onChange={(e) => { setPlan(e.target.value as 'FREE' | 'PLUS'); if (e.target.value === 'FREE') setBillingCycle('MONTHLY'); }}><option>FREE</option><option>PLUS</option></select></label>
        <label className="text-sm">Chu kỳ thanh toán<select disabled={plan === 'FREE'} className={field} value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as typeof billingCycle)}><option value="MONTHLY">Theo tháng</option><option value="YEARLY">Theo năm</option></select></label>
        <label className="text-sm">Ngày bắt đầu gói<input aria-label="Ngày bắt đầu gói" className={field} type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></label>
        <div className="text-sm"><p>Ngày kết thúc dự kiến</p><p className="mt-1 rounded-lg border border-dashed border-slate-300 px-3 py-2 font-medium">{plan === 'FREE' ? 'Không giới hạn' : end ? new Date(`${end}T00:00:00+07:00`).toLocaleDateString('vi-VN') : 'Tính từ ngày lưu'}</p></div>
        <label className="text-sm sm:col-span-2 lg:col-span-4">Lý do thay đổi<textarea required minLength={3} maxLength={500} aria-label="Lý do đổi gói" className={field} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">Chọn ngày bắt đầu mới để gia hạn. Cần lý do ít nhất 3 ký tự.</p><button className={button} disabled={saving || !changed || reason.trim().length < 3}>{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div></form>}
      {view !== 'plan' && <CompanyTokenPanel key={subscription.companyId} companyId={subscription.companyId} admin refresh={refresh} />}
    </> : <p className="text-sm text-slate-600">Chọn doanh nghiệp ở bộ lọc để gán gói và quản lý token từng HR.</p>}
    {view !== 'accounts' && subscription && <BillingAuditPanel key={subscription.companyId} refresh={refresh} scope="company" companyId={subscription.companyId} />}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
  return null;
}

function PlanEditor({ plan, onSaved }: { plan: ServicePlan; onSaved: () => void }) {
  const [draft, setDraft] = useState(plan);
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const receipt = useRef({ signature: '', key: '' });
  const save = async () => {
    setSaving(true); setStatus('');
    const signature = JSON.stringify([draft, reason]);
    if (receipt.current.signature !== signature) receipt.current = { signature, key: crypto.randomUUID() };
    try { await billingApi.savePlan(draft, reason, receipt.current.key); toast.success('Đã lưu cấu hình gói.'); onSaved(); }
    catch { setStatus('Không thể lưu cấu hình gói.'); }
    finally { setSaving(false); }
  };
  const fields = [['monthlyPriceVnd', 'Giá dịch vụ / doanh nghiệp / tháng (VND)', 0, 100000000], ['tokenLimit', 'Token mỗi tài khoản', 1000, 1000000000], ['cycleDays', 'Chu kỳ đặt lại token (ngày)', 1, 366], ['maxCvPerCall', 'Số CV tối đa mỗi lần chạy', 1, 200], ['maxOutputTokens', 'Giới hạn token trả lời mỗi CV', 1024, 32768]] as const;
  return <form onSubmit={(e) => { e.preventDefault(); if (!saving) void save(); }} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5"><div className="space-y-4"><div className="flex items-center justify-between gap-2"><h4 className="font-bold">Cấu hình {plan.name}</h4><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${plan.name === 'PLUS' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>Phiên bản {plan.version}</span></div>{plan.name === 'PLUS' && <PlanPriceCalculator onApply={(price) => setDraft({ ...draft, monthlyPriceVnd: price })} />}<div className="grid gap-4 sm:grid-cols-2">{fields.map(([key, label, min, max]) => <label key={key} className="text-sm">{label}<PlanNumberInput disabled={key === 'monthlyPriceVnd' && plan.name === 'FREE'} label={`${plan.name} ${label}`} min={min} max={max} value={draft[key] ?? 0} onChange={(value) => setDraft({ ...draft, [key]: value })} />{(key === 'tokenLimit' || key === 'maxOutputTokens') && <span className="mt-1 block text-xs text-slate-500">≈ {formatNumber(draft[key] / 1000000, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} triệu token</span>}{key === 'monthlyPriceVnd' && <span className="mt-1 block text-xs text-slate-500">{formatNumber(draft[key] ?? 0)} VNĐ / tháng</span>}</label>)}<div className="text-sm"><p>Số tài khoản tối đa mỗi công ty</p><p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 font-medium">Không giới hạn</p></div></div></div><div className="space-y-3"><label className="block text-sm">Lý do điều chỉnh<input required minLength={3} maxLength={500} className={field} value={reason} onChange={(e) => setReason(e.target.value)} /></label><button disabled={saving || reason.trim().length < 3} className={`${button} w-full`}>{saving ? 'Đang lưu…' : `Lưu cấu hình ${plan.name}`}</button>{status && <p role="alert" className="text-sm text-red-700">{status}</p>}</div></form>;
}

const auditActions: Record<string, string> = { PLAN_CONFIG: 'Cập nhật cấu hình gói', PRICE_VERSION: 'Cập nhật đơn giá AI', COMPANY_PLAN: 'Đổi gói doanh nghiệp' };
function auditValues(value: unknown) {
  if (!value || typeof value !== 'object') return [];
  const labels: Record<string, string> = { monthlyPriceVnd: 'Giá / doanh nghiệp / tháng', tokenLimit: 'Token mỗi HR', cycleDays: 'Chu kỳ (ngày)', maxCvPerCall: 'CV mỗi lần chấm', maxOutputTokens: 'Token trả lời tối đa', inputUsd: 'Đơn giá đầu vào (USD/triệu token)', outputUsd: 'Đơn giá đầu ra (USD/triệu token)' };
  return Object.entries(value).flatMap(([key, amount]) => {
    if (labels[key] && typeof amount === 'number') return [[labels[key], `${formatNumber(amount)}${key === 'monthlyPriceVnd' ? ' VNĐ' : ''}`]];
    if (key === 'plan' && typeof amount === 'string') return [['Gói dịch vụ', amount]];
    if (key === 'billingCycle' && typeof amount === 'string') return [['Chu kỳ thanh toán', amount === 'YEARLY' ? 'Theo năm' : 'Theo tháng']];
    if (key === 'startsAt' && typeof amount === 'string') return [['Ngày bắt đầu', tokenDate(amount)]];
    return [];
  });
}
export function BillingAuditPanel({ refresh, scope = 'system', companyId, initiallyOpen = false }: { refresh: number; scope?: 'all' | 'system' | 'company'; companyId?: string; initiallyOpen?: boolean }) {
  const [entries, setEntries] = useState<Array<{ id: string; createdAt: string; actorId: string; action: string; targetId: string; reason: string; after: unknown }>>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(initiallyOpen);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setError('');
    void api.get('/admin/billing-audit', { params: { page, ...(scope === 'all' ? {} : { scope }), ...(scope === 'company' ? { companyId } : {}) }, signal: controller.signal }).then((res) => { if (!controller.signal.aborted) { setEntries(res.data.data); setTotal(res.data.total); setError(''); } }).catch(() => { if (!controller.signal.aborted) setError('Không thể tải lịch sử thay đổi.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, refresh, open, scope, companyId]);
  return <details open={open} className="rounded-lg border border-slate-200 bg-white p-4" onToggle={(e) => setOpen(e.currentTarget.open)}><summary className="cursor-pointer font-semibold">{scope === 'company' ? 'Lịch sử thay đổi gói của doanh nghiệp' : scope === 'all' ? 'Nhật ký thay đổi' : 'Nhật ký bảng giá hệ thống'}</summary>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {loading && <p className="mt-3 text-sm text-slate-500">Đang tải lịch sử…</p>}
    {open && !loading && !error && total === 0 && <p className="mt-3 text-sm text-slate-500">Chưa có thay đổi.</p>}
    <ul className="mt-3 max-h-80 space-y-3 overflow-auto text-sm">{entries.map((entry) => <li key={entry.id} className="rounded-lg bg-slate-50 p-3"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{auditActions[entry.action] ?? 'Cập nhật cấu hình'}{['FREE', 'PLUS'].includes(entry.targetId) ? ` · ${entry.targetId}` : ''}</p><time className="text-xs text-slate-500">{tokenDate(entry.createdAt)}</time></div><p className="mt-1 text-xs text-slate-500">{entry.actorId === 'SYSTEM_MIGRATION' ? 'Hệ thống · Thiết lập giá demo' : 'Quản trị viên'}</p>{entry.actorId !== 'SYSTEM_MIGRATION' && <p className="mt-2 break-words text-slate-600">{entry.reason}</p>}<dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">{auditValues(entry.after).map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3"><dt className="text-slate-500">{label}</dt><dd className="font-medium">{value}</dd></div>)}</dl></li>)}</ul>
    <Pagination page={page} total={total} onChange={setPage} label="Phân trang lịch sử thay đổi" />
  </details>;
}
