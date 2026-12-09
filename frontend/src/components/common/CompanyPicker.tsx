import { useEffect, useId, useRef, useState } from 'react';
import { getAdminCompanies, type CompanyList } from '../../services/adminCompanyApi';
import { Pagination } from './Pagination';

export function CompanyPicker({ value, onChange, label, selectedName, plan, allLabel = 'Tất cả doanh nghiệp' }: { value: string; onChange: (id: string, name: string) => void; label: string; selectedName?: string | null; plan?: string; allLabel?: string }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [name, setName] = useState(selectedName ?? '');
  const [page, setPage] = useState(1);
  const [view, setView] = useState<'default' | 'all'>('default');
  const [result, setResult] = useState<CompanyList>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState(-1);
  useEffect(() => { if (!value) setName(''); else if (selectedName) setName(selectedName); }, [value, selectedName]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setError('');
    const timer = window.setTimeout(() => {
      void getAdminCompanies({ search, page, view, ...(plan ? { plan } : {}) }, controller.signal).then((response) => {
        if (!controller.signal.aborted) setResult({ ...response, total: response.total ?? response.data.length, limit: response.limit ?? 50 });
      }).catch(() => { if (!controller.signal.aborted) setError('Không thể tải công ty. Gõ để tìm lại.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, search, page, view, plan]);
  const choose = (companyId: string, companyName: string) => { setName(companyName); onChange(companyId, companyName); setOpen(false); setSearch(''); setPage(1); setActive(-1); };
  return <div ref={root} className="relative w-full sm:w-auto sm:min-w-60 text-sm" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}><label htmlFor={id} className="block font-medium">{label}</label><input id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-options`} aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `${id}-option-${active}` : undefined} autoComplete="off" placeholder={allLabel} value={open ? search : value ? name || 'Đã chọn doanh nghiệp' : ''} onFocus={() => { setOpen(true); setSearch(''); setPage(1); setActive(-1); }} onChange={(event) => { setOpen(true); setSearch(event.target.value); setPage(1); setActive(-1); }} onKeyDown={(event) => {
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
    const options = result?.data ?? [];
    if (open && options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); setActive((current) => (current + (event.key === 'ArrowDown' ? 1 : options.length - 1) + options.length) % options.length); }
    if (open && event.key === 'Enter') { event.preventDefault(); if (active >= 0 && options[active] && !loading) choose(options[active].id, options[active].name); }
  }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal" />{open && <div className="absolute left-0 top-full z-40 mt-1 w-full sm:min-w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-xl"><button type="button" onClick={() => choose('', '')} className="w-full rounded-lg px-2 py-2 text-left font-medium text-blue-700 hover:bg-blue-50">{allLabel}</button>{result?.compact && <p className="px-2 py-1 text-xs text-slate-500">7 công ty hoạt động gần nhất</p>}{loading && <p role="status" className="px-2 py-2 text-slate-500">Đang tìm công ty…</p>}{error && <p role="alert" className="px-2 py-2 text-red-700">{error}</p>}<ul id={`${id}-options`} role="listbox" aria-label="Kết quả tìm công ty" className="max-h-64 overflow-auto">{result?.data.map((company, index) => <li key={company.id} id={`${id}-option-${index}`} role="option" aria-selected={value === company.id} className={active === index ? 'rounded-lg bg-blue-50' : ''}><button type="button" disabled={loading} onClick={() => choose(company.id, company.name)} className="w-full rounded-lg px-2 py-2 text-left hover:bg-blue-50 disabled:opacity-50">{company.name}</button></li>)}</ul>{!loading && result?.data.length === 0 && <p className="p-2 text-slate-500">Không tìm thấy công ty.</p>}<button type="button" onClick={() => { setView('all'); setPage(1); }} className="mt-2 min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-semibold text-blue-700">Xem tất cả</button>{result && (view === 'all' || search) && <Pagination page={page} pageSize={result.limit} total={result.total} onChange={setPage} label="Phân trang chọn công ty" />}</div>}</div>;
}
