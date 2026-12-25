// Sinh src/theme-light.css: lớp đè màu cho chế độ sáng (html[data-theme="light"]).
// Ứng dụng viết màu tối trực tiếp bằng class Tailwind (CDN), nên script quét các class màu đang dùng trong src/
// và ánh xạ sang bảng màu giấy sáng. Chạy lại khi thêm class màu mới: node scripts/gen-light-theme.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PALETTE = { // Tailwind v3 (50, 100, 200, 700, 800)
  amber: ['#fffbeb', '#fef3c7', '#fde68a', '#b45309', '#92400e'], yellow: ['#fefce8', '#fef9c3', '#fef08a', '#a16207', '#854d0e'],
  emerald: ['#ecfdf5', '#d1fae5', '#a7f3d0', '#047857', '#065f46'], green: ['#f0fdf4', '#dcfce7', '#bbf7d0', '#15803d', '#166534'],
  rose: ['#fff1f2', '#ffe4e6', '#fecdd3', '#be123c', '#9f1239'], red: ['#fef2f2', '#fee2e2', '#fecaca', '#b91c1c', '#991b1b'],
  sky: ['#f0f9ff', '#e0f2fe', '#bae6fd', '#0369a1', '#075985'], blue: ['#eff6ff', '#dbeafe', '#bfdbfe', '#1d4ed8', '#1e40af'],
  cyan: ['#ecfeff', '#cffafe', '#a5f3fc', '#0e7490', '#155e75'], teal: ['#f0fdfa', '#ccfbf1', '#99f6e4', '#0f766e', '#115e59'],
  indigo: ['#eef2ff', '#e0e7ff', '#c7d2fe', '#4338ca', '#3730a3'], violet: ['#f5f3ff', '#ede9fe', '#ddd6fe', '#6d28d9', '#5b21b6'],
  purple: ['#faf5ff', '#f3e8ff', '#e9d5ff', '#7e22ce', '#6b21a8'], orange: ['#fff7ed', '#ffedd5', '#fed7aa', '#c2410c', '#9a3412'],
  pink: ['#fdf2f8', '#fce7f3', '#fbcfe8', '#be185d', '#9d174d'], lime: ['#f7fee7', '#ecfccb', '#d9f99d', '#4d7c0f', '#3f6212'],
  fuchsia: ['#fdf4ff', '#fae8ff', '#f5d0fe', '#a21caf', '#86198f'],
};
const NEUTRAL = new Set(['slate', 'stone', 'zinc', 'gray', 'neutral', 'ink']);
const NEUTRAL_BG = { 950: '#f6f1e7', 900: '#fffdf8', 850: '#fbf7ef', 800: '#f2ebdd', 750: '#ece3d1', 700: '#e5dac5', 600: '#d8cab0', 500: '#c3b291' };
const NEUTRAL_TEXT = { 50: '#231b13', 100: '#271f16', 200: '#2f261c', 300: '#3f3427', 400: '#5d5042', 500: '#77695a', 600: '#8b7d6c' };
const NEUTRAL_BORDER = { 950: '#e2d6bf', 900: '#e2d6bf', 800: '#ddd0b6', 700: '#d6c7aa', 600: '#cbb994', 500: '#bba985' };

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const withAlpha = (hex, alpha) => (alpha == null ? hex : `rgb(${hexToRgb(hex).join(' ')} / ${alpha})`);

function lightColor(prop, family, shade, alpha) {
  if (family === 'white') {
    // Chữ trắng thường nằm trên nút màu, nền trắng đặc giữ nguyên; lớp phủ trắng mờ → lớp phủ đen mờ.
    if (prop === 'text' || alpha == null) return null;
    return withAlpha('#000000', Math.round(alpha * 80) / 100);
  }
  if (family === 'black') return null;
  if (NEUTRAL.has(family)) {
    if (prop === 'text' || prop === 'placeholder') return NEUTRAL_TEXT[shade] ? withAlpha(NEUTRAL_TEXT[shade], alpha) : null;
    if (prop === 'border' || prop === 'divide' || prop === 'ring') return NEUTRAL_BORDER[shade] ? withAlpha(NEUTRAL_BORDER[shade], alpha) : null;
    return NEUTRAL_BG[shade] ? withAlpha(NEUTRAL_BG[shade], alpha) : null; // bg, from, via, to
  }
  const p = PALETTE[family];
  if (!p) return null;
  if (prop === 'text' || prop === 'placeholder') return shade <= 300 ? withAlpha(p[4], alpha) : shade <= 400 ? withAlpha(p[3], alpha) : null;
  if (prop === 'border' || prop === 'divide' || prop === 'ring') return shade >= 800 ? withAlpha(p[2], alpha ?? 1) : null;
  return shade >= 900 ? withAlpha(p[1], alpha) : null; // nền màu đậm → nền màu nhạt
}

const files = [];
const walk = (dir) => readdirSync(dir).forEach((f) => { const p = join(dir, f); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|html)$/.test(f) && files.push(p); });
walk('src'); files.push('index.html');
const RE = /(?<![\w-])((?:hover:|focus:|group-hover:)?)(bg|text|border|from|via|to|ring|divide|placeholder)-(slate|stone|zinc|gray|neutral|ink|white|black|[a-z]+)(?:-(\d{2,3}))?(?:\/(\d{1,3}))?(?![\w-])/g;
const found = new Set();
for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(RE)) found.add(m[0]);

const esc = (s) => s.replace(/[:/.]/g, (c) => `\\${c}`);
const rules = [];
for (const cls of [...found].sort()) {
  const [, variant, prop, family, shadeRaw, alphaRaw] = cls.match(new RegExp(RE.source));
  const shade = shadeRaw ? Number(shadeRaw) : (family === 'white' || family === 'black' ? 0 : null);
  if (shade == null) continue;
  const alpha = alphaRaw ? Number(alphaRaw) / 100 : null;
  const color = lightColor(prop, family, shade, alpha);
  if (!color) continue;
  const pseudo = variant === 'hover:' ? ':hover' : variant === 'focus:' ? ':focus' : '';
  const sel = variant === 'group-hover:' ? `html[data-theme="light"] .group:hover .${esc(cls)}` : `html[data-theme="light"] .${esc(cls)}${pseudo}`;
  const decl = {
    bg: `background-color: ${color}`, text: `color: ${color}`, border: `border-color: ${color}`, divide: `border-color: ${color}`,
    ring: `--tw-ring-color: ${color}`, placeholder: `color: ${color}`,
    from: `--tw-gradient-from: ${color} var(--tw-gradient-from-position); --tw-gradient-to: rgb(255 255 255 / 0) var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to)`,
    via: `--tw-gradient-to: rgb(255 255 255 / 0) var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), ${color} var(--tw-gradient-via-position), var(--tw-gradient-to)`,
    to: `--tw-gradient-to: ${color} var(--tw-gradient-to-position)`,
  }[prop];
  const target = prop === 'placeholder' ? `${sel}::placeholder` : prop === 'divide' ? `${sel} > :not([hidden]) ~ :not([hidden])` : sel;
  rules.push(`${target} { ${decl} !important; }`);
}
writeFileSync('src/theme-light.css', `/* TỰ SINH bởi scripts/gen-light-theme.mjs — không sửa tay. Chỉnh tay ở src/theme-light-custom.css. */\n${rules.join('\n')}\n`);
console.log(`${found.size} class màu, ${rules.length} quy tắc chế độ sáng`);

// ---------- Phần 2: đổi màu CSS riêng trong src/styles.css ----------
// Nền tối → nền giấy sáng, chữ sáng → chữ mực, viền sáng mờ → viền nâu mờ. Bỏ qua tranh cảnh và lá số (có bộ màu riêng).
const SKIP = /(^|[\s,>+~(])(html|body)\b|\.chart-theme|\.landing-(sky|sun|moon|hero|pavilion|stars|mist|celestial|full-moon|scroll-hint|eyebrow|intro|actions|primary|secondary)|\.home-poem|\.moon-svg|\.chart-create-(atmosphere|moon|water|mist)|\.book-|\.seal-stamp|\.badge-|\.tuhoa-svg|::?(before|after)/;
const COLOR_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|rgba?\([^)]*\)/g;
const parseColor = (c) => {
  if (c.startsWith('#')) {
    let h = c.slice(1); if (h.length <= 4) h = [...h].map((x) => x + x).join('');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return { r, g, b, a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  const n = c.match(/[\d.]+%?/g).map((x) => (x.endsWith('%') ? Number(x.slice(0, -1)) / 100 : Number(x)));
  return { r: n[0], g: n[1], b: n[2], a: n[3] ?? 1 };
};
const lum = ({ r, g, b }) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const fmt = (r, g, b, a) => (a >= 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${Math.round(a * 100) / 100})`);
const mix = (a, b, t) => Math.round(a + (b - a) * t);

function mapColor(raw, prop) {
  const c = parseColor(raw); const L = lum(c);
  const isText = /^(color|fill|stroke|caret-color|-webkit-text-fill-color)$/.test(prop);
  const isBorder = /border|outline/.test(prop);
  if (isText) {
    if (L < 0.5) return null;
    const warm = c.r >= c.b + 25; // vàng/đồng → nâu đậm, còn lại → mực
    return warm ? fmt(mix(150, 110, L), mix(100, 70, L), mix(35, 20, L), c.a) : fmt(mix(70, 35, L), mix(60, 28, L), mix(48, 20, L), Math.max(c.a, 0.72));
  }
  if (isBorder) {
    if (L >= 0.45) return fmt(130, 100, 55, Math.min(1, c.a * 1.3 + 0.08));
    if (L < 0.2) return fmt(217, 204, 178, c.a);
    return null;
  }
  // nền
  if (L < 0.25) { const t = L / 0.25; return fmt(mix(255, 236, t), mix(252, 226, t), mix(245, 208, t), c.a); }
  if (L > 0.75 && c.a <= 0.3) return fmt(90, 70, 40, Math.min(c.a * 0.9, 0.2)); // lớp phủ sáng mờ → lớp phủ tối mờ
  return null;
}

function transformCss(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  const walkBlock = (prefixAt) => {
    while (i < css.length) {
      const open = css.indexOf('{', i); const close = css.indexOf('}', i);
      if (close !== -1 && (open === -1 || close < open)) { i = close + 1; return; }
      if (open === -1) { i = css.length; return; }
      const selector = css.slice(i, open).trim(); i = open + 1;
      if (selector.startsWith('@media') || selector.startsWith('@supports')) {
        const inner = []; const saved = out.length; walkBlockInto(inner); if (inner.length) out.push(`${selector} {\n${inner.join('\n')}\n}`); void saved; continue;
      }
      if (selector.startsWith('@')) { skipBlock(); continue; }
      const end = css.indexOf('}', i); const body = css.slice(i, end); i = end + 1;
      emit(selector, body, prefixAt ?? out);
    }
  };
  const walkBlockInto = (target) => {
    while (i < css.length) {
      const open = css.indexOf('{', i); const close = css.indexOf('}', i);
      if (close !== -1 && (open === -1 || close < open)) { i = close + 1; return; }
      const selector = css.slice(i, open).trim(); i = open + 1;
      if (selector.startsWith('@')) { skipBlock(); continue; }
      const end = css.indexOf('}', i); const body = css.slice(i, end); i = end + 1;
      emit(selector, body, target);
    }
  };
  const skipBlock = () => { let depth = 1; while (i < css.length && depth) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; } };
  const emit = (selector, body, target) => {
    const selectors = selector.split(',').map((s) => s.trim()).filter((s) => s && !SKIP.test(s) && !s.startsWith(':root') && !s.startsWith('*') && !/^(h[1-6]|button|input|select|textarea|a)\b/.test(s));
    if (!selectors.length) return;
    const decls = [];
    for (const d of body.split(';')) {
      const k = d.indexOf(':'); if (k < 0) continue;
      const prop = d.slice(0, k).trim().toLowerCase(); const value = d.slice(k + 1).trim();
      if (prop.startsWith('--') || /shadow|filter|mask/.test(prop) || !COLOR_RE.test(value)) { COLOR_RE.lastIndex = 0; continue; }
      COLOR_RE.lastIndex = 0;
      let changed = false;
      const next = value.replace(COLOR_RE, (m) => { const r = mapColor(m, prop); if (r) { changed = true; return r; } return m; });
      if (changed) decls.push(`${prop}: ${next}`);
    }
    if (decls.length) target.push(`${selectors.map((s) => `html[data-theme="light"] ${s}`).join(', ')} { ${decls.join('; ')}; }`);
  };
  walkBlock();
  return out;
}
const custom = transformCss(readFileSync('src/styles.css', 'utf8'));
writeFileSync('src/theme-light-auto.css', `/* TỰ SINH bởi scripts/gen-light-theme.mjs từ src/styles.css — không sửa tay. */\n${custom.join('\n')}\n`);
console.log(`${custom.length} quy tắc CSS riêng được đổi màu`);
