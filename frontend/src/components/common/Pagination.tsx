import { useEffect, useId, useState } from 'react';
import { formatNumber } from '../../shared/utils/format';

export function Pagination({ page, total, onChange, label, allowPageInput = false, pageSize = 10 }: { page: number; total: number; onChange: (page: number) => void; label: string; allowPageInput?: boolean; pageSize?: number }) {
  const [draft, setDraft] = useState(String(page));
  const [error, setError] = useState('');
  const errorId = useId();
  useEffect(() => { setDraft(String(page)); setError(''); }, [page]);
  if (total <= pageSize && !allowPageInput) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return <nav aria-label={label} className="mt-3 flex flex-wrap items-center gap-3 text-sm"><button type="button" className="min-h-[40px] rounded-lg border px-3 py-2 disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)}>Trước</button><span>Trang {page} / {pages} · {allowPageInput ? formatNumber(total) : total} mục</span><button type="button" className="min-h-[40px] rounded-lg border px-3 py-2 disabled:opacity-40" disabled={page >= pages} onClick={() => onChange(page + 1)}>Sau</button>{allowPageInput && <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
    event.preventDefault();
    const next = Number(draft);
    if (!/^\d+$/.test(draft) || !Number.isSafeInteger(next) || next < 1 || next > pages) { setError(`Nhập số trang từ 1 đến ${formatNumber(pages)}.`); return; }
    setError(''); onChange(next);
  }}><label className="flex items-center gap-2">Tới trang<input aria-label="Số trang" inputMode="numeric" value={draft} onChange={(event) => { setDraft(event.target.value); setError(''); }} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} className="w-20 rounded-lg border border-slate-300 px-3 py-2" /></label><button className="min-h-[40px] rounded-lg border px-3 py-2">Đi</button>{error && <p id={errorId} role="alert" className="text-red-700">{error}</p>}</form>}</nav>;
}
