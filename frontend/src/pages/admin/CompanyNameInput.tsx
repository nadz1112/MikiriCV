import { useEffect, useId, useState } from 'react';
import { api } from '../../services/api';

interface Props {
  id: string; value: string; onChange: (value: string) => void; disabled?: boolean;
  invalid?: boolean; describedBy?: string;
}

/** Free text with suggestions only after typing; no native datalist arrow. */
export function CompanyNameInput({ id, value, onChange, disabled, invalid, describedBy }: Props) {
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  useEffect(() => {
    const controller = new AbortController();
    void api.get('/users/companies', { signal: controller.signal }).then(({ data }: { data: { data: Array<{ id: string; name: string }> } }) => {
      if (!controller.signal.aborted) setCompanies(data.data);
    }).catch(() => { /* Suggestions are optional; free text remains usable. */ });
    return () => controller.abort();
  }, []);
  const suggestions = value.trim() ? companies.filter((company) => (company.name ?? '').toLocaleLowerCase('vi').includes(value.trim().toLocaleLowerCase('vi')) && company.name !== value).slice(0, 8) : [];
  const shown = open && suggestions.length > 0;
  const choose = (name: string) => { onChange(name); setOpen(false); setActive(-1); };
  return <div className="relative"><input id={id} role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={listId} aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined} aria-invalid={invalid} aria-describedby={describedBy} required disabled={disabled} autoComplete="off" value={value} onChange={(event) => { onChange(event.target.value); setOpen(true); setActive(-1); }} onBlur={() => setOpen(false)} onKeyDown={(event) => {
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
    if (shown && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); setActive((current) => (current + (event.key === 'ArrowDown' ? 1 : suggestions.length - 1) + suggestions.length) % suggestions.length); }
    if (shown && active >= 0 && event.key === 'Enter') { event.preventDefault(); choose(suggestions[active].name); }
  }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />{shown && <ul id={listId} role="listbox" aria-label="Doanh nghiệp hiện có" className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">{suggestions.map((company, index) => <li key={company.id} id={`${listId}-${index}`} role="option" aria-selected={active === index} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(company.name)} className={`cursor-pointer rounded px-3 py-2 text-sm hover:bg-blue-50 ${active === index ? 'bg-blue-50 text-blue-800' : ''}`}>{company.name}</li>)}</ul>}</div>;
}
