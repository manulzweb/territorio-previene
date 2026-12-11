import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './print.css';

/**
 * Renders `children` in a portal under <body> and prints only that. `onDone` runs when the print dialog closes.
 * The sheet is invisible on screen: the page shows its own preview of the same cards.
 */
export function PrintSheet({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  const host = useRef<HTMLDivElement | null>(null);
  if (!host.current) {
    host.current = document.createElement('div');
    host.current.className = 'qr-print-root';
  }
  useEffect(() => {
    const node = host.current!;
    document.body.appendChild(node);
    document.body.classList.add('qr-printing');
    const finish = () => {
      document.body.classList.remove('qr-printing');
      onDone();
    };
    window.addEventListener('afterprint', finish, { once: true });
    // Let the QR images decode before the dialog freezes the page.
    const timer = window.setTimeout(() => window.print(), 250);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
      document.body.classList.remove('qr-printing');
      node.remove();
    };
  }, [onDone]);
  return createPortal(children, host.current);
}
