import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { ModalPortal } from '../../components/common/ModalPortal';

export function AdminDrawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const content = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    content.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <ModalPortal><div className="fixed inset-0 z-[70] bg-slate-950/40"><aside ref={content} role="dialog" aria-modal="true" aria-label={title} onKeyDown={(event) => {
    if (event.key === 'Escape') { event.preventDefault(); close.current(); }
    if (event.key === 'Tab') {
      const items = content.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]');
      if (!items?.length) return;
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1].focus(); }
      if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
    }
  }} className="absolute inset-y-0 right-0 w-full max-w-4xl overflow-y-auto border-l border-slate-200 bg-white px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl"><div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4"><h2 className="text-xl font-bold">{title}</h2><button type="button" aria-label="Đóng ngăn công ty" onClick={onClose} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg p-2 text-slate-600 hover:bg-slate-100"><X aria-hidden="true" /></button></div>{children}</aside></div></ModalPortal>;
}
