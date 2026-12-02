import { AdminDrawer } from './AdminDrawer';
import { formatNumber, formatCurrency } from '../../shared/utils/format';
import { Pagination } from '../../components/common/Pagination';
import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getAdminDashboard, type AdminDashboard, type DashboardRange, type EnterpriseActivity } from '../../services/adminDashboardApi';
import { useAutoRefresh } from '../../shared/hooks/useAutoRefresh';
import { SubscriptionPlans, SystemServiceSettings, TokenProgress } from '../../components/common/SubscriptionPlans';
import { billingApi } from '../../services/subscriptionApi';

type SortKey = 'companyName' | 'jobCount' | 'candidateCount' | 'matchCount' | 'tokens' | 'lastLoginAt';
const number = formatNumber;
const recordedCost = (value?: string | null) => formatCurrency(value, 'USD');
const panel = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm';

export function CompaniesPage({ managementOnly = false, drawer = false }: { managementOnly?: boolean; drawer?: boolean }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [range, setRange] = useState<DashboardRange>('7d');
  const [params] = useSearchParams();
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
  const requestId = useRef(0);
  const load = useCallback(async (signal: AbortSignal, background = false) => {
    const request = ++requestId.current;
    if (!background) setError('');
    try {
      const response = await getAdminDashboard(range, signal, companyId || undefined);
      if (!signal.aborted && request === requestId.current) { setData(response); setAiContext(`${companyId}:${range}`); setError(''); }
    } catch {
      if (!signal.aborted && request === requestId.current) setError('Không thể tải Quản lý doanh nghiệp. Vui lòng thử lại.');
    } finally { if (!signal.aborted && request === requestId.current) setLoading(false); }
  }, [range, companyId]);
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
    return [...(data?.enterprises ?? [])].sort((a, b) => {
      const av = value(a); const bv = value(b);
      const comparison = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv, 'vi') : Number(av) - Number(bv);
      return sort.ascending ? comparison : -comparison;
    });
  }, [data, sort]);
  const changeSort = (key: SortKey) => setSort((current) => ({ key, ascending: current.key === key ? !current.ascending : key === 'companyName' }));
  const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd');
  const filtered = enterprises.filter((row) => normalized(row.companyName ?? '').includes(normalized(search.trim())) && (planFilter === 'all' || row.subscription?.name === planFilter));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 10)));
  const visible = filtered.slice((currentPage - 1) * 10, currentPage * 10);
  const expanded = enterprises.find((enterprise) => enterprise.id === expandedId && enterprise.id !== null);
  const selected = enterprises.find((enterprise) => enterprise.id === companyId);
  const selectCompany = (id: string) => { setCompanyId(id); setTab('plan'); };
  const companyDetails = data && companyId ? <><button onClick={() => { selectCompany(''); setExpandedId(null); }} className="mt-5 text-sm font-semibold text-blue-600">← Tất cả doanh nghiệp</button><div role="tablist" aria-label="Chi tiết doanh nghiệp" className="mt-4 flex flex-wrap gap-2">{[["plan", "Gói dịch vụ"], ["accounts", "Tài khoản HR"], ["usage", "Sử dụng AI"]].map(([key, label]) => <button role="tab" aria-selected={tab === key} key={key} onClick={() => setTab(key)} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === key ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{label}</button>)}</div>
        {tab === "usage" && !loading && !error && aiContext === `${companyId}:${range}` && <><div className="my-5 grid gap-4 sm:grid-cols-3">{[['Token đầu vào', number(data.ai.inputTokens)], ['Token đầu ra', number(data.ai.outputTokens)], ['Chi phí Gemini đã ghi nhận', recordedCost(data.ai.actualCostUsd)]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}</div>
        <div className="my-4 grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Token suy luận</p><p className="mt-2 text-xl font-bold">{number(data.ai.thinkingTokens ?? 0)}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Chi phí AI đã ghi nhận theo phiên bản đơn giá (USD)</p><p className="mt-2 text-xl font-bold">{recordedCost(data.ai.actualCostUsd)}</p><p className="mt-1 text-xs text-slate-500">{data.ai.callsWithoutPrice ?? 0} lần gọi chưa xác định chi phí; tổng trên có thể chưa đầy đủ.</p></div></div>

        <p className="text-xs text-slate-500">{number(data.ai.calls)} lần gọi · {number(data.ai.callsWithoutTokenData)} lần chưa có đủ dữ liệu token. Tổng chi phí lấy từ đơn giá đã lưu cho từng lần gọi, không tính lại lịch sử bằng giá hiện tại và không cộng tiền mô phỏng.</p>
        {data.ai.calls === 0 ? <p className="py-12 text-center text-slate-500">Chưa có lịch sử sử dụng AI trong khoảng thời gian này.</p> : <>
          <div className="mt-5 h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.ai.daily}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date"/><YAxis allowDecimals={false} tickFormatter={(value: number) => formatNumber(value)}/><Tooltip formatter={(value: number) => formatNumber(value)}/><Legend/><Line name="Token đầu vào" dataKey="inputTokens" stroke="#2563eb" dot={false}/><Line name="Token đầu ra" dataKey="outputTokens" stroke="#7c3aed" dot={false}/></LineChart></ResponsiveContainer></div>
          {<div className="mt-5 h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.ai.daily.map((day) => ({ ...day, actualCostUsd: day.actualCostUsd == null ? null : Number(day.actualCostUsd) }))}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date"/><YAxis tickFormatter={(value: number) => formatNumber(value)}/><Tooltip formatter={(value: number) => formatCurrency(value, 'USD')}/><Bar name="Chi phí Gemini đã ghi nhận (USD)" dataKey="actualCostUsd" fill="#0d9488"/></BarChart></ResponsiveContainer></div>}
        </>}</>}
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
      <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Quản lý theo doanh nghiệp</h2><p className="mt-1 text-sm text-slate-500">{selected?.companyName || 'Chọn doanh nghiệp để quản lý gói dịch vụ, tài khoản HR và sử dụng AI.'}</p></div><label className="text-sm font-medium">Doanh nghiệp: <select aria-label="Doanh nghiệp thống kê AI" value={companyId} onChange={(event) => selectCompany(event.target.value)} className="ml-2 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="">Tất cả doanh nghiệp</option>{enterprises.filter((enterprise) => enterprise.id !== null).map((enterprise) => <option key={enterprise.id} value={enterprise.id!}>{enterprise.companyName}</option>)}</select></label></div>
        {!drawer && companyDetails}
      </section>
      {drawer && companyId && <AdminDrawer title={selected?.companyName || 'Công ty'} onClose={() => selectCompany('')}>{companyDetails}</AdminDrawer>}
      <section className={panel}><h2 className="text-lg font-bold">Hoạt động theo doanh nghiệp</h2><p className="mt-1 text-sm text-slate-500">Token và chi phí API theo khoảng thời gian đã chọn.</p><div className="mt-4 flex flex-wrap items-end gap-3"><label className="min-w-48 flex-1 text-sm font-medium">Tìm doanh nghiệp<input aria-label="Tìm doanh nghiệp" placeholder="Tìm theo tên doanh nghiệp" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label><label className="text-sm font-medium">Gói dịch vụ<select aria-label="Lọc theo gói" value={planFilter} onChange={(event) => { setPlanFilter(event.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="all">Tất cả</option><option value="FREE">FREE</option><option value="PLUS">PLUS</option></select></label><label className="text-sm font-medium">Khoảng thời gian AI<select aria-label="Khoảng thời gian AI" value={range} onChange={(event) => { const value = event.target.value; if (value === '7d' || value === '30d' || value === 'all') setRange(value); }} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="7d">7 ngày</option><option value="30d">30 ngày</option><option value="all">Tất cả</option></select></label></div>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr>{([
          ['companyName', 'Doanh nghiệp'], ['jobCount', 'JD'], ['candidateCount', 'CV'], ['matchCount', 'Matching'], ['tokens', 'Token đã dùng'], ['lastLoginAt', 'Đăng nhập cuối'],
        ] as const).map(([key, label]) => <th key={key} aria-sort={sort.key === key ? sort.ascending ? 'ascending' : 'descending' : 'none'} className="px-4 py-3"><button onClick={() => changeSort(key)} className="font-semibold">{label}{sort.key === key ? sort.ascending ? ' ↑' : ' ↓' : ' ↕'}</button></th>)}<th className="px-4 py-3">Lượt gọi AI</th><th className="px-4 py-3">Gói dịch vụ</th><th className="px-4 py-3">Chi phí Gemini (USD)</th></tr></thead><tbody>
          {filtered.length === 0 ? <tr><td colSpan={9} className="p-8 text-center text-slate-500">{search || planFilter !== 'all' ? 'Không có doanh nghiệp phù hợp.' : 'Chưa có tài khoản doanh nghiệp.'}</td></tr> : visible.map((row) => <tr key={row.id ?? 'deleted-accounts'} onClick={() => { if (row.id) selectCompany(row.id); }} className={`border-t border-slate-100 ${row.id && row.id === companyId ? 'bg-blue-50' : 'hover:bg-slate-50'} ${row.id ? 'cursor-pointer' : ''}`}><td className={`border-l-4 px-4 py-3 ${row.id && row.id === companyId ? 'border-l-blue-600' : 'border-l-transparent'}`}>{row.id ? <button aria-current={companyId === row.id ? 'true' : undefined} onClick={(event) => { event.stopPropagation(); selectCompany(row.id!); }} className="text-left font-semibold text-blue-700 hover:underline">{row.companyName || 'Chưa có tên công ty'}</button> : <div className="font-medium">{row.companyName}</div>}<div className="mt-1 text-xs text-slate-500">{row.members?.filter((hr) => hr.isActive).length ?? 0} hoạt động / {row.members?.filter((hr) => !hr.isActive).length ?? 0} đã khóa</div>{row.id && <button onClick={(event) => { event.stopPropagation(); setExpandedId((current) => current === row.id ? null : row.id); }} aria-expanded={expandedId === row.id} aria-controls="company-hr-details" className="mt-1 text-xs font-medium text-blue-600">Xem HR</button>}</td><td className="px-4 py-3">{number(row.jobCount)}</td><td className="px-4 py-3">{number(row.candidateCount)}</td><td className="px-4 py-3">{number(row.matchCount)}</td><td className="px-4 py-3"><span className="font-medium">{number(row.inputTokens + row.outputTokens + (row.thinkingTokens ?? 0))}</span>{row.subscription && <><TokenProgress used={row.inputTokens + row.outputTokens + (row.thinkingTokens ?? 0)} limit={row.subscription.tokenLimit * row.hrCount} label={`Token đã dùng · ${row.companyName}`} /><p className="mt-1 max-w-48 text-xs text-slate-500">Trong khoảng đã chọn / tổng hạn mức HR mỗi chu kỳ</p></>}</td><td className="px-4 py-3">{row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Chưa đăng nhập'}</td><td className="px-4 py-3">{number(row.calls)}</td><td className="min-w-48 px-4 py-3">{row.subscription ? <><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${row.subscription.name === 'PLUS' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-700'}`}>{row.subscription.name}</span><p className="mt-2 text-xs text-slate-600">{number(row.subscription.tokenLimit)} token / HR / {row.subscription.cycleDays} ngày</p><p className="mt-1 text-xs text-slate-500">{row.subscription.endsAt ? `Hết hạn: ${new Date(row.subscription.endsAt).toLocaleDateString('vi-VN')}` : 'Không giới hạn thời hạn'}</p></> : '—'}</td><td className="px-4 py-3 font-medium tabular-nums">{recordedCost(row.actualCostUsd)}</td></tr>)}
        </tbody></table></div>
        <Pagination page={currentPage} total={filtered.length} onChange={setPage} label="Phân trang doanh nghiệp" />
        {expanded && <section id="company-hr-details" aria-label={`HR thuộc ${expanded.companyName}`} className="mt-5 rounded-xl border border-blue-100 bg-blue-50/40 p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-bold">Tài khoản HR · {expanded.companyName}</h3><button onClick={() => setExpandedId(null)} className="text-sm font-semibold text-blue-700">Thu gọn</button></div><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead><tr>{['Họ tên HR', 'Email', 'Trạng thái', 'JD', 'CV', 'Matching', 'Token đầu vào', 'Token đầu ra', 'Lượt gọi AI'].map((heading) => <th key={heading} className="px-3 py-2">{heading}</th>)}</tr></thead><tbody>{expanded.members.length === 0 ? <tr><td colSpan={9} className="p-4 text-center text-slate-500">Chưa có tài khoản HR.</td></tr> : expanded.members.map((hr) => <tr key={hr.id} className="border-t border-blue-100"><td className="px-3 py-3 font-medium">{hr.fullName}</td><td className="px-3 py-3">{hr.email}</td><td className="px-3 py-3">{hr.isActive ? 'Hoạt động' : 'Đã khóa'}</td><td className="px-3 py-3">{number(hr.jobCount)}</td><td className="px-3 py-3">{number(hr.candidateCount)}</td><td className="px-3 py-3">{number(hr.matchCount)}</td><td className="px-3 py-3">{number(hr.inputTokens)}</td><td className="px-3 py-3">{number(hr.outputTokens)}</td><td className="px-3 py-3">{number(hr.calls)}</td></tr>)}</tbody></table></div></section>}
      </section>
    </>}
  </div>;
}
