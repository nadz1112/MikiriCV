import { AdminDrawer } from './AdminDrawer';
import { CompanyPicker } from '../../components/common/CompanyPicker';
import { useDebouncedValue } from '../../shared/hooks/useDebouncedValue';
import { AiCostNotice } from './AiCostNotice';
import { formatNumber, formatCurrency } from '../../shared/utils/format';
import { Pagination } from '../../components/common/Pagination';
import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminUsageCharts } from './AdminUsageCharts';
import { getAdminDashboard, type AdminDashboard, type DashboardRange, type EnterpriseActivity } from '../../services/adminDashboardApi';
import { useAutoRefresh } from '../../shared/hooks/useAutoRefresh';
import { SubscriptionPlans, SystemServiceSettings, TokenProgress } from '../../components/common/SubscriptionPlans';
import { billingApi } from '../../services/subscriptionApi';
import { useIsMobileViewport } from '../../shared/hooks/useIsMobileViewport';

type SortKey = 'companyName' | 'jobCount' | 'candidateCount' | 'matchCount' | 'tokens' | 'lastLoginAt';
const number = formatNumber;
const recordedCost = (value?: string | null) => formatCurrency(value, 'USD');
const panel = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm';

export function CompaniesPage({ managementOnly = false, drawer = false }: { managementOnly?: boolean; drawer?: boolean } = {}) {
  const isMobile = useIsMobileViewport();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [page, setPage] = useState(1);
  const [range, setRange] = useState<DashboardRange>('7d');
  const [params] = useSearchParams();
  const [companyView, setCompanyView] = useState<'default' | 'all'>(params.get('view') === 'all' ? 'all' : 'default');
  const [companyId, setCompanyId] = useState(params.get('companyId') ?? '');
  const [tab, setTab] = useState('plan');
  const [planFilter, setPlanFilter] = useState('all');
  const [tokenUsage, setTokenUsage] = useState<{ used: number; limit: number }>();
  const [tokenError, setTokenError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiContext, setAiContext] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({ key: 'companyName', ascending: true });
  const [customSort, setCustomSort] = useState(false);
  const requestId = useRef(0);
  const queryPage = (data?.companyPagination?.totalCompanies ?? 0) <= 50 && companyView === 'default' && !debouncedSearch ? 1 : page;
  const load = useCallback(async (signal: AbortSignal, background = false) => {
    const request = ++requestId.current;
    if (!background) setError('');
    try {
      const response = await getAdminDashboard(range, signal, companyId || undefined, undefined, { companyPage: queryPage, companySearch: debouncedSearch, companyView, companyPlan: planFilter === 'all' ? undefined : planFilter });
      if (!signal.aborted && request === requestId.current) { setData(response); setAiContext(`${companyId}:${range}`); setError(''); }
    } catch {
      if (!signal.aborted && request === requestId.current) setError('Không thể tải Quản lý doanh nghiệp. Vui lòng thử lại.');
    } finally { if (!signal.aborted && request === requestId.current) setLoading(false); }
  }, [range, companyId, queryPage, debouncedSearch, companyView, planFilter]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);
  useAutoRefresh((signal) => load(signal, true), !loading);
  useEffect(() => { setTokenUsage(undefined); }, [companyId]);
  useEffect(() => {
    let cancelled = false;
    setTokenError('');
    if (companyId) void billingApi.company(companyId).then((summary) => {
      if (!cancelled) setTokenUsage(summary.accounts.reduce((total, account) => ({ used: total.used + account.quota.used, limit: total.limit + account.quota.tokenLimit }), { used: 0, limit: 0 }));
    }).catch(() => { if (!cancelled) setTokenError('Không thể tải tiến độ token trong chu kỳ hiện tại.'); });
    return () => { cancelled = true; };
  }, [companyId, retry]);
  const enterprises = useMemo(() => {
    const value = (row: EnterpriseActivity): string | number => {
      if (sort.key === 'tokens') return row.inputTokens + row.outputTokens + (row.thinkingTokens ?? 0);
      if (sort.key === 'companyName') return row.companyName || row.fullName;
      if (sort.key === 'lastLoginAt') return row.lastLoginAt ? new Date(row.lastLoginAt).getTime() : 0;
      return row[sort.key];
    };
    if (data?.companyPagination?.compact && !customSort) return [...data.enterprises];
    return [...(data?.enterprises ?? [])].sort((a, b) => {
      const av = value(a); const bv = value(b);
      const comparison = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv, 'vi') : Number(av) - Number(bv);
      return sort.ascending ? comparison : -comparison;
    });
  }, [data, sort, customSort]);
  const changeSort = (key: SortKey) => { setCustomSort(true); setSort((current) => ({ key, ascending: current.key === key ? !current.ascending : key === 'companyName' })); };
  const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd');
  const filtered = data?.companyPagination ? enterprises : enterprises.filter((row) => normalized(row.companyName ?? '').includes(normalized(search.trim())) && (planFilter === 'all' || row.subscription?.name === planFilter));
  const localPages = !data?.companyPagination || (data.companyPagination.totalCompanies <= 50 && companyView === 'default' && !debouncedSearch);
  const currentPage = localPages ? Math.min(page, Math.max(1, Math.ceil(filtered.length / 10))) : page;
  const visible = localPages ? filtered.slice((currentPage - 1) * 10, currentPage * 10) : filtered;
  const expanded = enterprises.find((enterprise) => enterprise.id === expandedId && enterprise.id !== null);
  const selected = data?.selectedEnterprise?.id === companyId ? data.selectedEnterprise : enterprises.find((enterprise) => enterprise.id === companyId);
  const selectCompany = (id: string) => { setCompanyId(id); setTab('plan'); };
  const companyDetails = data && companyId ? <><button onClick={() => { selectCompany(''); setExpandedId(null); }} className="mt-5 min-h-[40px] text-sm font-semibold text-blue-600">← Tất cả doanh nghiệp</button><div role="tablist" aria-label="Chi tiết doanh nghiệp" className="mt-4 flex gap-2 overflow-x-auto pb-1">{[["plan", "Gói dịch vụ"], ["accounts", "Tài khoản HR"], ["usage", "Sử dụng AI"]].map(([key, label]) => <button role="tab" aria-selected={tab === key} key={key} onClick={() => setTab(key)} className={`min-h-[40px] whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium ${tab === key ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{label}</button>)}</div>
        {tab === "usage" && !loading && !error && aiContext === `${companyId}:${range}` && <><div className="my-5 grid gap-4 sm:grid-cols-3">{[['Token đầu vào', number(data.ai.inputTokens)], ['Token đầu ra', number(data.ai.outputTokens)], ['Chi phí Gemini đã ghi nhận', recordedCost(data.ai.actualCostUsd)]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}</div>
        <div className="my-4 grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Token suy luận</p><p className="mt-2 text-xl font-bold">{number(data.ai.thinkingTokens ?? 0)}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Chi phí AI đã ghi nhận theo phiên bản đơn giá (USD)</p><p className="mt-2 text-xl font-bold">{recordedCost(data.ai.actualCostUsd)}</p><p className="mt-1 text-xs text-slate-500">{data.ai.callsWithoutPrice ?? 0} lần gọi chưa xác định chi phí; tổng trên có thể chưa đầy đủ.</p></div></div>


        <AiCostNotice unknownCalls={data.ai.callsWithoutPrice} missingTokens={data.ai.callsWithoutTokenData} /><AdminUsageCharts ai={data.ai} showCost /></>}
        {tab === 'plan' && tokenError && <p role="alert" className="mt-4 text-sm text-red-700">{tokenError}<button onClick={() => setRetry((value) => value + 1)} className="ml-2 underline">Tải lại tiến độ</button></p>}
        {tab !== "usage" && <SubscriptionPlans key={companyId} admin view={tab === "accounts" ? "accounts" : "plan"} subscription={selected?.subscription} tokenUsage={tokenUsage} onUpdated={() => setRetry((value) => value + 1)} />}</> : null;
  return <div className="space-y-6 bg-[#F8FAFC] text-slate-900">
    {!managementOnly && <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Quản lý doanh nghiệp</h1><p className="mt-1 text-sm text-slate-500">Gói dịch vụ, tài khoản HR và sử dụng AI.</p></div>
    </div>}
    {!managementOnly && <SystemServiceSettings onUpdated={() => setRetry((value) => value + 1)} />}
    {loading && <div role="status" className={`${panel} text-center text-slate-500`}>Đang tải thống kê quản trị…</div>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">{error}<button onClick={() => setRetry((value) => value + 1)} className="ml-3 rounded-lg border border-red-300 px-3 py-1 font-semibold">Thử lại</button></div>}
    {data && <>
      <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Quản lý theo doanh nghiệp</h2><p className="mt-1 text-sm text-slate-500">{selected?.companyName || 'Chọn doanh nghiệp để quản lý gói dịch vụ, tài khoản HR và sử dụng AI.'}</p></div><CompanyPicker label="Doanh nghiệp thống kê AI" value={companyId} selectedName={selected?.companyName} onChange={(id) => selectCompany(id)} /></div>
        {!drawer && companyDetails}
      </section>
      {drawer && companyId && <AdminDrawer title={selected?.companyName || 'Công ty'} onClose={() => selectCompany('')}>{companyDetails}</AdminDrawer>}
      <section className={panel}><h2 className="text-lg font-bold">Hoạt động theo doanh nghiệp</h2><p className="mt-1 text-sm text-slate-500">{data.companyPagination?.compact ? '7 công ty hoạt động gần nhất.' : 'Token và chi phí API theo khoảng thời gian đã chọn.'}</p><div className="mt-4 flex flex-wrap items-end gap-3"><label className="min-w-48 flex-1 text-sm font-medium">Tìm doanh nghiệp<input aria-label="Tìm doanh nghiệp" placeholder="Tìm theo tên doanh nghiệp" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label><label className="text-sm font-medium">Gói dịch vụ<select aria-label="Lọc theo gói" value={planFilter} onChange={(event) => { setPlanFilter(event.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="all">Tất cả</option><option value="FREE">FREE</option><option value="PLUS">PLUS</option></select></label><label className="text-sm font-medium">Khoảng thời gian AI<select aria-label="Khoảng thời gian AI" value={range} onChange={(event) => { const value = event.target.value; if (value === '7d' || value === '30d' || value === 'all') setRange(value); }} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="7d">7 ngày</option><option value="30d">30 ngày</option><option value="all">Tất cả</option></select></label></div>
        {isMobile ? (
          <div className="mt-4 space-y-3">
            {filtered.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">{search || planFilter !== 'all' ? 'Không có doanh nghiệp phù hợp.' : 'Chưa có tài khoản doanh nghiệp.'}</p>
            ) : visible.map((row) => {
              const totalTokens = row.inputTokens + row.outputTokens + (row.thinkingTokens ?? 0);
              return (
                <article
                  key={row.id ?? 'deleted-accounts'}
                  onClick={() => { if (row.id) selectCompany(row.id); }}
                  className={`space-y-2.5 rounded-xl border p-4 text-sm ${row.id && row.id === companyId ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 bg-white'} ${row.id ? 'cursor-pointer' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {row.id ? (
                        <button
                          aria-current={companyId === row.id ? 'true' : undefined}
                          onClick={(event) => { event.stopPropagation(); selectCompany(row.id!); }}
                          className="text-left font-semibold text-blue-700 hover:underline"
                        >
                          {row.companyName || 'Chưa có tên công ty'}
                        </button>
                      ) : <div className="font-medium">{row.companyName}</div>}
                      <p className="text-xs text-slate-500">{row.members?.filter((hr) => hr.isActive).length ?? 0} hoạt động / {row.members?.filter((hr) => !hr.isActive).length ?? 0} đã khóa</p>
                      {row.id && (
                        <button
                          onClick={(event) => { event.stopPropagation(); setExpandedId((current) => current === row.id ? null : row.id); }}
                          aria-expanded={expandedId === row.id}
                          aria-controls="company-hr-details"
                          className="mt-1 text-xs font-medium text-blue-600"
                        >
                          Xem HR
                        </button>
                      )}
                    </div>
                    {row.subscription && (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${row.subscription.name === 'PLUS' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-700'}`}>
                        {row.subscription.name}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <span>JD: <strong>{number(row.jobCount)}</strong> · CV: <strong>{number(row.candidateCount)}</strong></span>
                    <span>Matching: <strong>{number(row.matchCount)}</strong> · AI: <strong>{number(row.calls)}</strong></span>
                    <span>Token: <strong>{number(totalTokens)}</strong></span>
                    <span>Chi phí: <strong>{recordedCost(row.actualCostUsd)}</strong></span>
                  </div>
                  {row.subscription && (
                    <div className="space-y-1">
                      <TokenProgress used={totalTokens} limit={row.subscription.tokenLimit * row.hrCount} label={`Token đã dùng · ${row.companyName}`} />
                      <p className="text-xs text-slate-500">
                        {number(row.subscription.tokenLimit)} token / HR / {row.subscription.cycleDays} ngày · {row.subscription.endsAt ? `Hết hạn: ${new Date(row.subscription.endsAt).toLocaleDateString('vi-VN')}` : 'Không giới hạn thời hạn'}
                      </p>
                    </div>
                  )}
                  <div className="text-xs text-slate-400">Đăng nhập cuối: {row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa đăng nhập'}</div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr>{([
            ['companyName', 'Doanh nghiệp'], ['jobCount', 'JD'], ['candidateCount', 'CV'], ['matchCount', 'Matching'], ['tokens', 'Token đã dùng'], ['lastLoginAt', 'Đăng nhập cuối'],
          ] as const).map(([key, label]) => <th key={key} aria-sort={sort.key === key && (!data.companyPagination?.compact || customSort) ? sort.ascending ? 'ascending' : 'descending' : 'none'} className="px-4 py-3"><button onClick={() => changeSort(key)} className="font-semibold">{label}{sort.key === key && (!data.companyPagination?.compact || customSort) ? sort.ascending ? ' ↑' : ' ↓' : ' ↕'}</button></th>)}<th className="px-4 py-3">Lượt gọi AI</th><th className="px-4 py-3">Gói dịch vụ</th><th className="px-4 py-3">Chi phí Gemini (USD)</th></tr></thead><tbody>
            {filtered.length === 0 ? <tr><td colSpan={9} className="p-8 text-center text-slate-500">{search || planFilter !== 'all' ? 'Không có doanh nghiệp phù hợp.' : 'Chưa có tài khoản doanh nghiệp.'}</td></tr> : visible.map((row) => <tr key={row.id ?? 'deleted-accounts'} onClick={() => { if (row.id) selectCompany(row.id); }} className={`border-t border-slate-100 ${row.id && row.id === companyId ? 'bg-blue-50' : 'hover:bg-slate-50'} ${row.id ? 'cursor-pointer' : ''}`}><td className={`border-l-4 px-4 py-3 ${row.id && row.id === companyId ? 'border-l-blue-600' : 'border-l-transparent'}`}>{row.id ? <button aria-current={companyId === row.id ? 'true' : undefined} onClick={(event) => { event.stopPropagation(); selectCompany(row.id!); }} className="text-left font-semibold text-blue-700 hover:underline">{row.companyName || 'Chưa có tên công ty'}</button> : <div className="font-medium">{row.companyName}</div>}<div className="mt-1 text-xs text-slate-500">{row.members?.filter((hr) => hr.isActive).length ?? 0} hoạt động / {row.members?.filter((hr) => !hr.isActive).length ?? 0} đã khóa</div>{row.id && <button onClick={(event) => { event.stopPropagation(); setExpandedId((current) => current === row.id ? null : row.id); }} aria-expanded={expandedId === row.id} aria-controls="company-hr-details" className="mt-1 text-xs font-medium text-blue-600">Xem HR</button>}</td><td className="px-4 py-3">{number(row.jobCount)}</td><td className="px-4 py-3">{number(row.candidateCount)}</td><td className="px-4 py-3">{number(row.matchCount)}</td><td className="px-4 py-3"><span className="font-medium">{number(row.inputTokens + row.outputTokens + (row.thinkingTokens ?? 0))}</span>{row.subscription && <><TokenProgress used={row.inputTokens + row.outputTokens + (row.thinkingTokens ?? 0)} limit={row.subscription.tokenLimit * row.hrCount} label={`Token đã dùng · ${row.companyName}`} /><p className="mt-1 max-w-48 text-xs text-slate-500">Trong khoảng đã chọn / tổng hạn mức HR mỗi chu kỳ</p></>}</td><td className="px-4 py-3">{row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa đăng nhập'}</td><td className="px-4 py-3">{number(row.calls)}</td><td className="min-w-48 px-4 py-3">{row.subscription ? <><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${row.subscription.name === 'PLUS' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-700'}`}>{row.subscription.name}</span><p className="mt-2 text-xs text-slate-600">{number(row.subscription.tokenLimit)} token / HR / {row.subscription.cycleDays} ngày</p><p className="mt-1 text-xs text-slate-500">{row.subscription.endsAt ? `Hết hạn: ${new Date(row.subscription.endsAt).toLocaleDateString('vi-VN')}` : 'Không giới hạn thời hạn'}</p></> : '—'}</td><td className="px-4 py-3 font-medium tabular-nums">{recordedCost(row.actualCostUsd)}</td></tr>)}
          </tbody></table></div>
        )}
        {data.companyPagination?.compact && <button type="button" onClick={() => { setCompanyView('all'); setPage(1); }} className="mt-4 min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-blue-700">Xem tất cả doanh nghiệp</button>}
        {!data.companyPagination?.compact && <Pagination page={currentPage} pageSize={localPages ? 10 : data.companyPagination?.limit ?? 10} total={localPages ? filtered.length : data.companyPagination?.total ?? 0} onChange={setPage} label="Phân trang doanh nghiệp" allowPageInput={!localPages} />}
        {expanded && <section id="company-hr-details" aria-label={`HR thuộc ${expanded.companyName}`} className="mt-5 rounded-xl border border-blue-100 bg-blue-50/40 p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-bold">Tài khoản HR · {expanded.companyName}</h3><button onClick={() => setExpandedId(null)} className="text-sm font-semibold text-blue-700">Thu gọn</button></div>{isMobile ? (
          <div className="mt-3 space-y-2">
            {expanded.members.length === 0 ? <p className="p-4 text-center text-sm text-slate-500">Chưa có tài khoản HR.</p> : expanded.members.map((hr) => (
              <div key={hr.id} className="rounded-lg border border-blue-100 bg-white p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{hr.fullName}</span>
                  <span className={hr.isActive ? 'text-emerald-700' : 'text-rose-700'}>{hr.isActive ? 'Hoạt động' : 'Đã khóa'}</span>
                </div>
                <div className="text-slate-500">{hr.email}</div>
                <div className="text-slate-700">JD: {number(hr.jobCount)} · CV: {number(hr.candidateCount)} · Matching: {number(hr.matchCount)} · Lượt gọi: {number(hr.calls)}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead><tr>{['Họ tên HR', 'Email', 'Trạng thái', 'JD', 'CV', 'Matching', 'Token đầu vào', 'Token đầu ra', 'Lượt gọi AI'].map((heading) => <th key={heading} className="px-3 py-2">{heading}</th>)}</tr></thead><tbody>{expanded.members.length === 0 ? <tr><td colSpan={9} className="p-4 text-center text-slate-500">Chưa có tài khoản HR.</td></tr> : expanded.members.map((hr) => <tr key={hr.id} className="border-t border-blue-100"><td className="px-3 py-3 font-medium">{hr.fullName}</td><td className="px-3 py-3">{hr.email}</td><td className="px-3 py-3">{hr.isActive ? 'Hoạt động' : 'Đã khóa'}</td><td className="px-3 py-3">{number(hr.jobCount)}</td><td className="px-3 py-3">{number(hr.candidateCount)}</td><td className="px-3 py-3">{number(hr.matchCount)}</td><td className="px-3 py-3">{number(hr.inputTokens)}</td><td className="px-3 py-3">{number(hr.outputTokens)}</td><td className="px-3 py-3">{number(hr.calls)}</td></tr>)}</tbody></table></div>
        )}</section>}
      </section>
    </>}
  </div>;
}
