import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export type NotificationKind = 'success' | 'error' | 'warning' | 'info';
export const notificationCard = 'rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl';
export function NotificationIcon({ kind }: { kind: NotificationKind }) {
  const Icon = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info }[kind];
  const color = { success: 'bg-emerald-50 text-emerald-700', error: 'bg-red-50 text-red-700', warning: 'bg-amber-50 text-amber-700', info: 'bg-blue-50 text-blue-700' }[kind];
  return <span aria-hidden="true" className={`inline-flex shrink-0 rounded-full p-2 ${color}`}><Icon size={20} /></span>;
}
