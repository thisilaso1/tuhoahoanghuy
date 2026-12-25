import { useState, type ReactNode } from 'react';

/** Khối thu gọn được (details/summary); nhớ trạng thái mở/đóng theo id trên máy. */
export function Fold({ id, title, info, defaultOpen = false, className = '', children }: {
  id: string; title: ReactNode; info?: ReactNode; defaultOpen?: boolean; className?: string; children: ReactNode;
}) {
  const key = `hoai_nguyet_fold:${id}`;
  const [open, setOpen] = useState(() => {
    try { const v = localStorage.getItem(key); return v === null ? defaultOpen : v === '1'; } catch { return defaultOpen; }
  });
  return <details className={className} open={open} onToggle={(e) => {
    const next = (e.currentTarget as HTMLDetailsElement).open;
    setOpen(next);
    try { localStorage.setItem(key, next ? '1' : '0'); } catch { /* ignore */ }
  }}>
    <summary className="cursor-pointer select-none">{typeof title === 'string' ? <strong>{title}</strong> : title}
      {info && <span className="ml-2 text-xs font-normal opacity-75">· {info}</span>}</summary>
    {children}
  </details>;
}
