import { formatNumber } from '../../shared/utils/format';
import { useEffect, useState } from 'react';

export function PlanNumberInput({ value, onChange, label, min, max, disabled = false }: { value: number; onChange: (value: number) => void; label: string; min: number; max: number; disabled?: boolean }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { setText(String(value)); }, [value]);
  return <input aria-label={label} required disabled={disabled} type="text" inputMode="numeric" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50" value={focused || text === '' ? text : formatNumber(text)} onChange={(e) => {
    const next = e.target.value.replace(/\./g, '').replace(/^0+(?=\d)/, ''); setText(next);
    const number = Number(next);
    e.target.setCustomValidity(next === '' || !Number.isInteger(number) || number < min || number > max ? `Nhập số nguyên từ ${formatNumber(min)} đến ${formatNumber(max)}.` : '');
    if (next !== '' && Number.isFinite(number)) onChange(number);
  }} />;
}
