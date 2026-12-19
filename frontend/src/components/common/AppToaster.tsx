import toast, { Toaster, resolveValue } from 'react-hot-toast';
import { LoaderCircle, X } from 'lucide-react';
import { notificationCard, NotificationIcon } from './NotificationStyle';

/** A single visual renderer; existing toast.xxx calls and HR durations stay intact. */
export function AppToaster({ admin = false }: { admin?: boolean }) {
  return <Toaster position="top-right" containerStyle={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }} toastOptions={{ duration: 3500, ...(admin ? { error: { duration: Infinity } } : {}) }}>{(notification) => <div {...notification.ariaProps} role={notification.type === 'error' ? 'alert' : 'status'} aria-live={notification.type === 'error' ? 'assertive' : 'polite'} aria-atomic="true" className={`${notificationCard} flex w-full max-w-sm items-start gap-3 p-4 text-sm ${notification.visible ? 'opacity-100' : 'opacity-0'}`}>
    {notification.icon ?? (notification.type === 'loading' ? <LoaderCircle aria-hidden="true" className="animate-spin text-blue-600" /> : <NotificationIcon kind={notification.type === 'success' ? 'success' : notification.type === 'error' ? 'error' : 'info'} />)}<div className="min-w-0 flex-1 break-words leading-6">{resolveValue(notification.message, notification)}</div><button type="button" onClick={() => toast.dismiss(notification.id)} aria-label="Đóng thông báo" className="shrink-0 rounded-lg p-1 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><X size={18} aria-hidden="true" /></button>
  </div>}</Toaster>;
}
