import { useEffect, useRef, type ReactNode } from 'react';

/** Native modal dialog: focus trap, Esc and backdrop come from the browser. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-ink-600 bg-ink-900 p-0 text-ink-100 shadow-2xl backdrop:bg-ink-950/80 backdrop:backdrop-blur-sm"
    >
      {open && (
        <>
          <header className="border-b border-ink-700 px-5 py-4">
            <h2 className="text-base font-semibold">{title}</h2>
          </header>
          <div className="px-5 py-4 text-sm text-ink-200">{children}</div>
          {footer && (
            <footer className="flex justify-end gap-2 border-t border-ink-700 px-5 py-3">{footer}</footer>
          )}
        </>
      )}
    </dialog>
  );
}
