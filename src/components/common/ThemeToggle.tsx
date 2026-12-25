import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type Theme = 'dark' | 'light';
export const THEME_KEY = 'hoai_nguyet_theme';
const current = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f6f1e7' : '#101A29');
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* bộ nhớ bị chặn: vẫn đổi trong phiên */ }
}

/** Công tắc hai chế độ Sáng / Tối, nhớ trên máy (localStorage). */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [theme, setTheme] = useState<Theme>(current);
  useEffect(() => { applyTheme(theme); }, [theme]);
  return (
    <div role="radiogroup" aria-label="Chế độ giao diện" className={`theme-toggle inline-flex items-center rounded-full border border-amber-900/40 bg-slate-900/90 p-0.5 ${className}`}>
      {([['light', 'Sáng', Sun], ['dark', 'Tối', Moon]] as const).map(([value, label, Icon]) => (
        <button key={value} type="button" role="radio" aria-checked={theme === value} title={`Chế độ ${label.toLowerCase()}`}
          onClick={() => setTheme(value)}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] transition ${theme === value ? 'theme-toggle-on bg-amber-500 text-slate-950' : 'text-stone-400 hover:text-amber-200'}`}>
          <Icon size={13} /><span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
};
