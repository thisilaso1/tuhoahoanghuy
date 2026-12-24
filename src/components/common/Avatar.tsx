import { useState } from 'react';
import { initials } from '../../api/forum';

/** Round avatar: the uploaded picture, or the initials of the name when there is none (or it fails to load). */
export function Avatar({ name, url, size = 36, className = '' }: { name: string; url?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)) };
  if (url && failed !== url) {
    return <img src={url} alt={`Ảnh đại diện của ${name}`} width={size} height={size} loading="lazy" decoding="async"
      onError={() => setFailed(url)} style={style}
      className={`inline-block shrink-0 rounded-full border border-amber-700/50 bg-slate-800 object-cover ${className}`} />;
  }
  return <span aria-hidden="true" style={style}
    className={`inline-flex shrink-0 select-none items-center justify-center rounded-full border border-amber-700/50 bg-slate-800 font-semibold text-amber-200 ${className}`}>
    {initials(name)}
  </span>;
}
