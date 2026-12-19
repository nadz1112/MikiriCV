import { X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { useEffect, useId, useRef } from 'react';
import { notificationCard, NotificationIcon } from './NotificationStyle';

interface ConfirmDialogProps { title: string; description: string; confirmText: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }
export function ConfirmDialog({ title, description, confirmText, onConfirm, onCancel, busy = false }: ConfirmDialogProps) {
  const id = useId();
  const container = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    container.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <ModalPortal>
    <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/40 p-4" role="presentation">
      <section ref={container} role="alertdialog" aria-modal="true" aria-live="assertive" aria-busy={busy} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) { event.preventDefault(); onCancel(); }
        if (event.key === 'Tab') {
          const buttons = container.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
          if (!buttons?.length) { event.preventDefault(); return; }
          if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons[buttons.length - 1].focus(); }
          if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) { event.preventDefault(); buttons[0].focus(); }
        }
      }} className={`${notificationCard} max-h-[90vh] w-full max-w-md overflow-y-auto p-6`}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3"><NotificationIcon kind="warning" /><h2 id={`${id}-title`} className="text-lg font-bold">{title}</h2></div>
          <button type="button" disabled={busy} onClick={onCancel} aria-label="Đóng" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <p id={`${id}-description`} className="mt-3 text-sm leading-6 text-slate-600">{description}</p>
        <div className="mt-6 flex justify-end gap-2"><button type="button" disabled={busy} onClick={onCancel} className="min-h-[40px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50">Hủy</button><button type="button" disabled={busy} onClick={onConfirm} className="min-h-[40px] rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Đang xử lý…' : confirmText}</button></div>
      </section>
    </div>
  </ModalPortal>;
}
