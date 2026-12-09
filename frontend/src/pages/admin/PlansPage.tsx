import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { billingApi } from '../../services/subscriptionApi';
import { AiBillingPanel } from '../../components/common/AiBillingPanel';
import { BillingAuditPanel, SystemServiceSettings, tokenDate } from '../../components/common/SubscriptionPlans';
import { formatCurrency } from '../../shared/utils/format';
import { CompaniesPage } from './CompaniesPage';
import { useIsMobileViewport } from '../../shared/hooks/useIsMobileViewport';

const tabs = [['config', 'Cấu hình gói'], ['companies', 'Công ty'], ['prices', 'Đơn giá AI'], ['audit', 'Nhật ký thay đổi']] as const;

function PriceVersions({ revision }: { revision: number }) {
  const isMobile = useIsMobileViewport();
  const [prices, setPrices] = useState<Awaited<ReturnType<typeof billingApi.prices>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void billingApi.prices().then((value) => { if (!cancelled) { setPrices(value); setError(''); } }).catch(() => { if (!cancelled) setError('Không thể tải phiên bản đơn giá.'); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision, retry]);
  return <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold">Các phiên bản đơn giá AI</h2><p className="mt-1 text-sm text-slate-500">Tối đa 50 phiên bản gần nhất. Giá mới chỉ áp dụng cho lần gọi mới.</p>{error && <p role="alert" className="mt-3 text-red-700">{error} <button onClick={() => setRetry((value) => value + 1)} className="underline">Thử lại</button></p>}{loading && <p className="mt-4 text-sm text-slate-500">Đang tải phiên bản đơn giá…</p>}{isMobile ? (
    <div className="mt-4 space-y-2.5">
      {prices.map((price) => (
        <article key={price.id} className="space-y-1.5 rounded-xl border border-slate-200 p-3.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">{price.model}</span>
            <span className="font-mono text-xs text-slate-500" title={price.id}>{price.id.slice(0, 8)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
            <span>Đầu vào: <strong>{formatCurrency(price.inputUsd, 'USD')}</strong></span>
            <span>Đầu ra: <strong>{formatCurrency(price.outputUsd, 'USD')}</strong></span>
          </div>
          <p className="text-xs text-slate-400">Tạo lúc: {tokenDate(price.createdAt)}</p>
        </article>
      ))}
      {!loading && !error && !prices.length && <p className="p-6 text-center text-sm text-slate-500">Chưa có phiên bản đơn giá.</p>}
    </div>
  ) : (
    <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr>{['Phiên bản', 'Model', 'Đầu vào (USD / triệu token)', 'Đầu ra & suy luận (USD / triệu token)', 'Tạo lúc'].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody>{prices.map((price) => <tr key={price.id} className="border-t border-slate-100"><td className="p-3 font-mono text-xs" title={price.id}>{price.id.slice(0, 8)}</td><td className="p-3 font-medium">{price.model}</td><td className="p-3">{formatCurrency(price.inputUsd, 'USD')}</td><td className="p-3">{formatCurrency(price.outputUsd, 'USD')}</td><td className="p-3">{tokenDate(price.createdAt)}</td></tr>)}{!loading && !error && !prices.length && <tr><td colSpan={5} className="p-8 text-center text-slate-500">Chưa có phiên bản đơn giá.</td></tr>}</tbody></table></div>
  )}</section>;
}

export function PlansPage() {
  const [params, setParams] = useSearchParams();
  const tab = tabs.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'config';
  const [revision, setRevision] = useState(0);
  return <div className="space-y-6 text-slate-900"><header><h1 className="text-2xl font-bold">Gói & token</h1><p className="mt-1 text-sm text-slate-500">Cấu hình hệ thống, gói công ty và lịch sử sử dụng được quản lý riêng.</p></header><div role="tablist" aria-label="Quản trị gói và token" className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-3">{tabs.map(([key, label]) => <button key={key} id={`plans-tab-${key}`} role="tab" aria-selected={tab === key} aria-controls={`plans-panel-${key}`} onClick={() => setParams((current) => { const next = new URLSearchParams(current); next.set('tab', key); return next; }, { replace: true })} className={`min-h-[40px] whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ${tab === key ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`}>{label}</button>)}</div><div id={`plans-panel-${tab}`} role="tabpanel" aria-labelledby={`plans-tab-${tab}`}>
    {tab === 'config' && <SystemServiceSettings plansOnly />}
    {tab === 'companies' && <CompaniesPage managementOnly drawer />}
    {tab === 'prices' && <div className="space-y-5"><AiBillingPanel onSaved={() => setRevision((value) => value + 1)} /><PriceVersions revision={revision} /></div>}
    {tab === 'audit' && <BillingAuditPanel refresh={0} scope="all" />}
  </div></div>;
}
