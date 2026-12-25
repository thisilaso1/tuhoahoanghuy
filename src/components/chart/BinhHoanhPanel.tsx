import { useEffect, useMemo, useState } from 'react';
import {
  analyzeBinhHoanh, dailyBalanceFlow, DAILY_LAYERS, findTuHoaBalances, HOA_ORIGIN_LABELS, NATURE_LABELS, RELATION_LABELS, TERM_LAYER_LABELS,
  type BinhHoanhVariable, type HoaTerm, type NatureLevel, type PalaceExpression, type RelationKind,
  type DailyBalanceDay,
} from '../../domain/binhHoanh';
import { LAYER_LABELS, type TransformationLayer } from '../../domain/dailyLimits';
import { Fold } from '../common/Fold';
import type { NhatHanOverlay } from './nhatHanOverlay';
import { lunarToSolar, solarToLunar } from '../../domain/lunarCalendar';
import type { NatalChart } from '../../domain/types';
import type { MonthlyLimitMethod } from '../../domain/annualLimits';
import { ArtificialBalanceSection, NaturalBalanceSection } from './BinhHoanhAnalysis';

interface Props { chart: NatalChart; lunarYear: number; lunarMonth: number; isLeap: boolean; monthlyMethod?: MonthlyLimitMethod; onNhatHanOverlay?: (overlay: NhatHanOverlay | null) => void }

type Mode = 'nhat_han' | 'tu_hoa' | 'tu_nhien' | 'nhan_tao' | 'dai_so';
const pad = (value: number) => String(value).padStart(2, '0');
const ALL_LAYERS: TransformationLayer[] = ['NGUYEN_CUC', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN'];
// Traditional 4×4 ring: palace (branch) index -> [column, row].
const RING: Record<number, [number, number]> = {
  5: [0, 0], 6: [1, 0], 7: [2, 0], 8: [3, 0], 4: [0, 1], 9: [3, 1], 3: [0, 2], 10: [3, 2], 2: [0, 3], 1: [1, 3], 0: [2, 3], 11: [3, 3],
};
const COLORS: Record<RelationKind, string> = { dong_nhat: '#7dd3a7', tuong_duong: '#f2c66d', can_bang_diem: '#8ab8ff' };

function firstSolarOfMonth(lunarYear: number, lunarMonth: number): string | null {
  try { const s = lunarToSolar(1, lunarMonth, lunarYear, false); return `${s.year}-${pad(s.month)}-${pad(s.day)}`; } catch { return null; }
}

/** Tự động phát hiện quan hệ bình hoành giữa 12 cung từ dữ liệu Hóa của lá số. */
export function BinhHoanhPanel({ chart, lunarYear, lunarMonth, isLeap, monthlyMethod, onNhatHanOverlay }: Props) {
  const [reviewDate, setReviewDate] = useState(() => firstSolarOfMonth(lunarYear, lunarMonth) ?? '');
  const [natureLevel, setNatureLevel] = useState<NatureLevel>('type_star');
  const [layers, setLayers] = useState<TransformationLayer[]>(ALL_LAYERS);
  const [outgoing, setOutgoing] = useState(true);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [focusPalace, setFocusPalace] = useState<number | null>(null);
  const [focusVariable, setFocusVariable] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('nhat_han');

  // Follow the Lưu niên / Nguyệt hạn chosen in the limit lookup.
  useEffect(() => { if (!isLeap) { const iso = firstSolarOfMonth(lunarYear, lunarMonth); if (iso) setReviewDate(iso); } }, [lunarYear, lunarMonth, isLeap]);

  const lunar = useMemo(() => {
    const [y, m, d] = reviewDate.split('-').map(Number);
    if (!y || !m || !d) return null;
    try { return solarToLunar(d, m, y); } catch { return null; }
  }, [reviewDate]);

  const result = useMemo(() => {
    if (!lunar) return { error: 'Chọn ngày xét hạn hợp lệ.' } as const;
    try {
      return analyzeBinhHoanh(chart, lunar.lYear, lunar.lMonth,
        { natureLevel, layers, outgoingIsMinus: outgoing, includeMonth: !lunar.isLeap, weights });
    } catch (error) { return { error: error instanceof Error ? error.message : 'Không phân tích được lá số.' } as const; }
  }, [chart, lunar, natureLevel, layers, outgoing, weights]);

  if ('error' in result) return <section className="chart-workspace-toolbar mb-4 rounded-xl p-3"><h2 className="font-semibold">Quan hệ bình hoành</h2><p className="text-sm">{result.error}</p></section>;

  const variable = (name: string) => result.variables.find((v) => v.name === name)!;
  const expression = (index: number) => result.expressions.find((e) => e.palaceIndex === index)!;
  const containing = focusVariable ? new Set(result.expressions.filter((e) => e.terms.some((t) => t.variable === focusVariable)).map((e) => e.palaceIndex)) : null;
  const linked = new Set(result.relations.flatMap((r) => [r.left, r.right]));
  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';
  const lunarText = lunar ? `âm ${lunar.lDay}/${lunar.lMonth}${lunar.isLeap ? ' nhuận' : ''}/${lunar.lYear}` : '';
  const modeSelect = <label className="flex flex-col">Cách tìm<select className={field} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
    <option value="nhat_han">Nhật hạn di khí (Sinh niên + Đại vận + Lưu niên + Nguyệt hạn)</option>
    <option value="tu_hoa">Theo Tứ Hóa A·B·C·D tại ngày xét hạn</option>
    <option value="tu_nhien">Bình hoành tự nhiên (lá số gốc + mốc đời)</option>
    <option value="nhan_tao">Bình hoành nhân tạo trong tháng (theo Nguyệt hạn)</option>
    <option value="dai_so">Đại số theo nguồn gốc biến (nâng cao)</option></select></label>;
  if (mode === 'tu_nhien') return <NaturalBalanceSection chart={chart} modeSelect={modeSelect} />;
  if (mode === 'nhan_tao') {
    return <ArtificialBalanceSection chart={chart} reviewDate={reviewDate} setReviewDate={setReviewDate} lunarText={lunarText}
      modeSelect={modeSelect} solarToLunar={solarToLunar} monthlyMethod={monthlyMethod} />;
  }
  if ((mode === 'tu_hoa' || mode === 'nhat_han') && lunar) {
    return <TuHoaBalanceSection key={mode} chart={chart} lunarYear={lunar.lYear} lunarMonth={lunar.lMonth} isLeap={lunar.isLeap}
      lunarDay={lunar.lDay} daily={mode === 'nhat_han'} monthlyMethod={monthlyMethod}
      reviewDate={reviewDate} setReviewDate={setReviewDate} lunarText={lunarText} modeSelect={modeSelect} onOverlay={onNhatHanOverlay} />;
  }

  const ExpressionChips = ({ expr }: { expr: PalaceExpression }) => <span className="inline-flex flex-wrap gap-1">
    {expr.terms.length ? expr.terms.map((term, i) => <button type="button" key={i} onClick={() => setFocusVariable(term.variable)}
      title={variable(term.variable).description}
      className={`rounded px-1 ${focusVariable === term.variable ? 'bg-amber-300 text-slate-950' : 'bg-white/10'}`}>
      {(i === 0 ? (term.sign < 0 ? '−' : '') : term.sign < 0 ? '− ' : '+ ') + term.variable}</button>) : '0'}
  </span>;

  const W = 4 * 120, H = 4 * 70;
  const center = (index: number) => { const [c, r] = RING[index]; return [c * 120 + 60, r * 70 + 35]; };

  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3" aria-labelledby="binh-hoanh-title">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="binh-hoanh-title" className="font-semibold">Quan hệ bình hoành (tự động phát hiện)</h2>
      <span className="text-xs opacity-80">{result.relations.length} quan hệ · {result.variables.length} biến</span>
    </div>
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col">Ngày xét hạn<input className={field} type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} /></label>
      <span className="pb-1">{lunarText}{lunar?.isLeap ? ' (tháng nhuận: chưa có quy tắc Nguyệt hạn, bỏ lớp Nguyệt hạn)' : ''}</span>
      {modeSelect}
      <label className="flex flex-col">Tương đương khi<select className={field} value={natureLevel} onChange={(e) => setNatureLevel(e.target.value as NatureLevel)}>
        {(Object.keys(NATURE_LABELS) as NatureLevel[]).map((key) => <option key={key} value={key}>{NATURE_LABELS[key]}</option>)}</select></label>
      <fieldset className="flex flex-wrap gap-2"><legend className="sr-only">Lớp Hóa</legend>
        {ALL_LAYERS.map((layer) => <label key={layer} className="flex items-center gap-1">
          <input type="checkbox" checked={layers.includes(layer)} onChange={(e) => setLayers(e.target.checked ? [...layers, layer] : layers.filter((l) => l !== layer))} />
          {layer === 'NGUYEN_CUC' ? 'Sinh Hóa' : LAYER_LABELS[layer]}</label>)}
        <label className="flex items-center gap-1"><input type="checkbox" checked={outgoing} onChange={(e) => setOutgoing(e.target.checked)} />Phi Hóa xuất tính trừ</label>
      </fieldset>
    </div>

    <div className="grid gap-3 lg:grid-cols-[480px_1fr]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[480px]" role="img" aria-label="Sơ đồ liên kết bình hoành giữa các cung">
        {result.relations.map((r, i) => { const [x1, y1] = center(r.left); const [x2, y2] = center(r.right);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLORS[r.kind]} strokeWidth={2} strokeDasharray={r.kind === 'can_bang_diem' ? '5 4' : undefined} opacity={0.85} />; })}
        {result.expressions.map((expr) => { const [c, r] = RING[expr.palaceIndex]; const active = focusPalace === expr.palaceIndex;
          const hit = containing?.has(expr.palaceIndex);
          return <g key={expr.palaceIndex} onClick={() => setFocusPalace(expr.palaceIndex)} style={{ cursor: 'pointer' }} role="button" aria-label={`Cung ${expr.palaceName}`}>
            <rect x={c * 120 + 6} y={r * 70 + 6} width={108} height={58} rx={8} fill={hit ? 'rgba(242,198,109,.25)' : 'rgba(10,20,32,.9)'}
              stroke={active ? '#f2c66d' : linked.has(expr.palaceIndex) ? '#9fb4c8' : 'rgba(255,255,255,.15)'} strokeWidth={active ? 2.5 : 1} />
            <text x={c * 120 + 60} y={r * 70 + 30} textAnchor="middle" fill="#e8eef5" fontSize="12">{expr.palaceName}</text>
            <text x={c * 120 + 60} y={r * 70 + 48} textAnchor="middle" fill="#9fb4c8" fontSize="10">
              {expr.terms.length} biến{expr.value !== null ? ` · ${expr.value}đ` : ''}</text>
          </g>; })}
        <text x={W / 2} y={H / 2 - 8} textAnchor="middle" fill="#9fb4c8" fontSize="11">Xanh: đồng nhất · Vàng: tương đương</text>
        <text x={W / 2} y={H / 2 + 10} textAnchor="middle" fill="#9fb4c8" fontSize="11">Lam đứt: cân bằng điểm</text>
      </svg>
      <div className="space-y-2 text-sm">
        {focusPalace !== null && <div className="rounded border border-amber-500/30 p-2">
          <strong>{expression(focusPalace).palaceName} = </strong><ExpressionChips expr={expression(focusPalace)} />
          {expression(focusPalace).value !== null && <span> = {expression(focusPalace).value} điểm</span>}
        </div>}
        {focusVariable && <VariableCard v={variable(focusVariable)} palaces={result.expressions.filter((e) => containing?.has(e.palaceIndex)).map((e) => e.palaceName)}
          onClose={() => setFocusVariable(null)} />}
        {focusPalace === null && !focusVariable && <p className="opacity-70">Nhấn vào một cung trên sơ đồ hoặc một biến để xem nguồn gốc Phi Hóa.</p>}
      </div>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left"><th className="p-1">Vế trái</th><th className="p-1">Biểu thức</th><th className="p-1">Vế phải</th><th className="p-1">Biểu thức</th>
          <th className="p-1">Quan hệ</th><th className="p-1">Điểm</th><th className="p-1">Ngày xét hạn</th></tr></thead>
        <tbody>{result.relations.map((r, i) => { const [l, rr] = [expression(r.left), expression(r.right)];
          return <tr key={i} className="align-top">
            <td className="p-1"><button type="button" className="underline" onClick={() => setFocusPalace(l.palaceIndex)}>{l.palaceName}</button></td>
            <td className="p-1"><ExpressionChips expr={l} /></td>
            <td className="p-1"><button type="button" className="underline" onClick={() => setFocusPalace(rr.palaceIndex)}>{rr.palaceName}</button></td>
            <td className="p-1"><ExpressionChips expr={rr} /></td>
            <td className="p-1"><span style={{ color: COLORS[r.kind] }}>{RELATION_LABELS[r.kind]}</span>
              {r.equivalences.length > 0 && <div className="text-xs opacity-80">{r.equivalences.map(([a, b]) => `${a} ≡ ${b}`).join(', ')}</div>}</td>
            <td className="p-1">{l.value !== null && rr.value !== null ? `${l.value} = ${rr.value}` : '—'}</td>
            <td className="p-1">{reviewDate.split('-').reverse().join('/')}<div className="text-xs opacity-70">{lunarText}</div></td>
          </tr>; })}
        {!result.relations.length && <tr><td colSpan={7} className="p-2 opacity-70">
          Không có cặp cung nào có biểu thức tương đương với các lớp và mức tương đương đang chọn. Thử mức "Cùng loại Hóa", đổi lớp Hóa hoặc nhập trọng số.</td></tr>}
        </tbody>
      </table>
    </div>

    <details className="text-sm">
      <summary className="cursor-pointer">Biểu thức 12 cung, nguồn gốc biến và trọng số ({result.variables.length} biến)</summary>
      <ul className="mt-2 space-y-1">{result.expressions.map((expr) => <li key={expr.palaceIndex}><strong>{expr.palaceName} = </strong><ExpressionChips expr={expr} />
        {expr.value !== null && <span> = {expr.value} điểm</span>}</li>)}</ul>
      <table className="mt-3 w-full text-xs">
        <thead><tr className="text-left"><th className="p-1">Biến</th><th className="p-1">Nguồn gốc</th><th className="p-1">Lớp</th><th className="p-1">Trọng số</th></tr></thead>
        <tbody>{result.variables.map((v) => <tr key={v.id}>
          <td className="p-1"><button type="button" onClick={() => setFocusVariable(v.name)} className="font-semibold underline">{v.name}</button></td>
          <td className="p-1">{v.description}</td><td className="p-1">{TERM_LAYER_LABELS[v.layer]}</td>
          <td className="p-1"><input className={field + ' w-20'} type="number" step="0.5" aria-label={`Trọng số ${v.name}`} value={weights[v.id] ?? ''}
            onChange={(e) => setWeights((current) => { const next = { ...current };
              if (e.target.value === '') delete next[v.id]; else next[v.id] = Number(e.target.value); return next; })} /></td>
        </tr>)}</tbody>
      </table>
      <p className="mt-1 text-xs opacity-70">Điểm của một vế chỉ hiện khi mọi biến của vế đó đã có trọng số.</p>
    </details>
  </section>;
}

function VariableCard({ v, palaces, onClose }: { v: BinhHoanhVariable; palaces: string[]; onClose: () => void }) {
  return <div className="rounded border border-amber-500/30 p-2">
    <div className="flex justify-between"><strong>Biến {v.name}</strong><button type="button" onClick={onClose} aria-label="Đóng">×</button></div>
    <div>{v.description}</div>
    <div className="text-xs opacity-80">Lớp: {TERM_LAYER_LABELS[v.layer]} · Hóa {v.type} · sao {v.star} · bản chất: {v.nature}</div>
    <div className="text-xs">Có mặt trong biểu thức các cung: {palaces.join(', ') || '—'}</div>
  </div>;
}

const LETTER_COLORS: Record<string, string> = { A: '#34c58a', B: '#e7b23c', C: '#3f7fd8', D: '#e2546c' };

function TuHoaBalanceSection({ chart, lunarYear, lunarMonth, lunarDay, isLeap, daily = false, monthlyMethod = 'tieu_han', reviewDate, setReviewDate, lunarText, modeSelect, onOverlay }: {
  chart: NatalChart; lunarYear: number; lunarMonth: number; lunarDay: number; isLeap: boolean; daily?: boolean; monthlyMethod?: MonthlyLimitMethod;
  reviewDate: string; setReviewDate: (value: string) => void; lunarText: string; modeSelect: React.ReactNode; onOverlay?: (overlay: NhatHanOverlay | null) => void;
}) {
  const [onChart, setOnChart] = useState(() => { try { return localStorage.getItem('hoai_nguyet_nhat_han_on_chart') !== '0'; } catch { return true; } });
  // Nhật hạn di khí: đủ bốn lớp Hóa khí, cung Nhật hạn đi theo ngày xét hạn.
  const [layers, setLayers] = useState<TransformationLayer[]>(daily ? DAILY_LAYERS : ['NGUYEN_CUC']);
  const [pickedPalace, setFocusPalace] = useState<number | null>(null);
  const [focusTerm, setFocusTerm] = useState<HoaTerm | null>(null);
  const flow = useMemo(() => {
    if (!daily || isLeap) return null;
    try { return dailyBalanceFlow(chart, lunarYear, lunarMonth, monthlyMethod, layers); } catch { return null; }
  }, [daily, chart, lunarYear, lunarMonth, monthlyMethod, layers, isLeap]);
  const today = flow?.days.find((d) => d.row.lunarDay === lunarDay) ?? null;
  const dayPalace = today?.row.branchIndex ?? null;
  useEffect(() => {
    if (!onOverlay) return;
    if (!daily || !today || !onChart) { onOverlay(null); return; }
    onOverlay({ dayPalace: today.row.branchIndex, label: `Nhật hạn ${today.row.lunarDay}/${today.row.lunarMonth} âm`,
      flights: today.phiKhi.filter((p) => !p.tuHoa).map((p) => ({ to: p.flight.toPalaceIndex!, type: p.flight.type, star: p.flight.star, phatTuong: p.level !== 'none' })) });
  }, [onOverlay, daily, today, onChart]);
  useEffect(() => () => onOverlay?.(null), [onOverlay]);
  useEffect(() => { if (daily) setFocusPalace(null); }, [daily, reviewDate]);
  // Nhật hạn di khí: hiện mọi quan hệ của ngày (có cung Nhật hạn hoặc có Hóa di khí); bấm cung để lọc.
  const focusPalace = pickedPalace === -1 ? null : pickedPalace ?? dayPalace;
  const balances = useMemo(() => {
    if (flow) return flow.all;
    try { return findTuHoaBalances(chart, lunarYear, lunarMonth, { layers, includeMonth: !isLeap }); } catch { return []; }
  }, [flow, today, chart, lunarYear, lunarMonth, layers, isLeap]);
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? '';
  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';
  const shown = focusPalace === null ? balances : balances.filter((b) => b.left === focusPalace || b.right === focusPalace);
  const W = 4 * 120, H = 4 * 70;
  const center = (index: number) => { const [c, r] = RING[index]; return [c * 120 + 60, r * 70 + 35]; };
  const linked = new Set(balances.flatMap((b) => [b.left, b.right]));
  const Terms = ({ terms }: { terms: HoaTerm[] }) => <span className="inline-flex flex-wrap items-center gap-1">
    {terms.map((term, i) => <span key={i} className="inline-flex items-center gap-1">{i > 0 && '+'}
      <button type="button" onClick={() => setFocusTerm(term)} title={term.description}
        className={`rounded-full px-1.5 font-semibold text-slate-950 ${term.origin === 'PHI_XUAT' ? 'ring-2 ring-white' : term.origin === 'DI_KHI' ? 'outline-dashed outline-1 outline-offset-1 outline-amber-200' : ''}`}
        style={{ background: LETTER_COLORS[term.letter] }}>{term.letter}</button></span>)}
  </span>;

  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3" aria-labelledby="binh-hoanh-title">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="binh-hoanh-title" className="font-semibold">{daily ? 'Nhật hạn di khí · bình hoành theo ngày' : 'Quan hệ bình hoành (tự động phát hiện)'}</h2>
      <span className="text-xs opacity-80">{balances.length} quan hệ · A Lộc · B Quyền · C Khoa · D Kỵ</span>
    </div>
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col">Ngày xét hạn<input className={field} type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} /></label>
      <span className="pb-1">{lunarText}</span>
      {modeSelect}
      <fieldset className="flex flex-wrap gap-2"><legend className="sr-only">Lớp Hóa</legend>
        {ALL_LAYERS.map((layer) => <label key={layer} className="flex items-center gap-1">
          <input type="checkbox" checked={layers.includes(layer)} onChange={(e) => setLayers(e.target.checked ? [...layers, layer] : layers.filter((l) => l !== layer))} />
          {layer === 'NGUYEN_CUC' ? 'Sinh Hóa' : LAYER_LABELS[layer]}</label>)}
      </fieldset>
    </div>
    {daily && (isLeap ? <p className="text-sm">Chưa có quy tắc Nhật hạn cho tháng nhuận.</p> : flow && <>
      <p className="text-sm">Nhật hạn {lunarText}: <strong>{today ? name(today.row.branchIndex) : '—'}</strong>
        {today && ` · ${today.balances.length} quan hệ bình hoành có cung này`}
        {onOverlay && <span className="ml-3 inline-flex items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1"><input type="checkbox" checked={onChart} onChange={(e) => {
            setOnChart(e.target.checked); try { localStorage.setItem('hoai_nguyet_nhat_han_on_chart', e.target.checked ? '1' : '0'); } catch { /* ignore */ }
          }} />Kẻ phi khí lên lá số</label>
          {onChart && <button type="button" className="rounded border border-amber-300/60 px-2 py-0.5"
            onClick={() => document.querySelector('.palace-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Xem trên lá số ↓</button>}
        </span>}</p>
      {today && (today.diKhi.length > 0
        ? <Fold id="nhan-khi" className="rounded border border-rose-300/40 bg-rose-500/10 p-2 text-xs"
          title={`Cung nhận khí phát tượng · ngày ${today.row.lunarDay}/${today.row.lunarMonth} âm (${today.row.solarDate.split('-').reverse().join('/')})`}
          info={`${name(today.row.branchIndex)} nhận ${today.diKhi.length} Hóa di khí · khí ${today.khi.map((t) => t.letter).join('')}`}>
          <div className="mt-1 overflow-x-auto"><table className="w-full">
            <thead><tr className="text-left">{['Cung nhận', 'Hóa nhận', 'Từ cung (vận thể)', 'Khí sau khi nhận', 'Tượng phát'].map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
            <tbody><tr className="align-top">
              <td className="p-1 font-semibold">{name(today.row.branchIndex)}<div className="font-normal opacity-70">Nhật hạn · cung bị tác động</div></td>
              <td className="p-1">{today.diKhi.map((t, i) => <span key={i} className="mr-1 rounded-full px-1.5 font-semibold text-slate-950" title={t.description} style={{ background: LETTER_COLORS[t.letter] }}>{t.letter}</span>)}</td>
              <td className="p-1"><ul className="space-y-0.5">{today.diKhi.map((t, i) => <li key={i}><strong>{name(t.fromPalaceIndex!)}</strong>: {t.type} ({t.star})
                <div className="opacity-70">{t.description.split(' → ')[0].replace(/^Di khí: /, '')}</div></li>)}</ul></td>
              <td className="p-1"><span className="font-mono">{today.khi.map((t) => t.letter).join(' + ')}</span>
                <ul className="mt-0.5 opacity-70">{today.khi.map((t, i) => <li key={i}>{t.letter}: {HOA_ORIGIN_LABELS[t.origin]}{t.origin === 'DI_KHI' ? ` từ ${name(t.fromPalaceIndex!)}` : ''} ({t.star})</li>)}</ul></td>
              <td className="p-1"><ul className="space-y-0.5">{today.tuong.map((t, i) => <li key={i}><strong>{t.letters}</strong>: {t.text}</li>)}</ul></td>
            </tr></tbody>
          </table></div>
          <p className="mt-1 opacity-60">Tượng tóm lược theo giáo trình Đại Hoa (song tượng tr.64–65, đơn tượng không thành vật tr.71). Cần luận thêm theo ý nghĩa cung {name(today.row.branchIndex)}.</p>
        </Fold>
        : <p className="text-xs opacity-70">{name(today.row.branchIndex)} không nhận di khí trong tháng này — không phát tượng, không phải ngày ứng.</p>)}
      {today && <KhuyetKhiTable day={today} name={name} />}
      {today && <PhiKhiTable day={today} name={name} />}
      {flow.diKhi.length > 0 && <Fold id="cung-tac-dong" className="text-xs" title="Các cung bị tác động trong tháng (nhận di khí) và ngày ứng"
        info={`${new Set(flow.diKhi.map((t) => t.toPalaceIndex)).size} cung`}>
        <ul className="mt-1 space-y-0.5">{[...new Set(flow.diKhi.map((t) => t.toPalaceIndex!))].map((palace) => <li key={palace}>
          <strong>{name(palace)}</strong>: {flow.diKhi.filter((t) => t.toPalaceIndex === palace).map((t) => `${t.letter} từ ${name(t.fromPalaceIndex!)}`).join(', ')}
          {' · ứng ngày '}{flow.days.filter((d) => d.row.branchIndex === palace).map((d) => `${d.row.lunarDay}/${d.row.lunarMonth} (${d.row.solarDate.split('-').reverse().slice(0, 2).join('/')})`).join(', ')}</li>)}</ul>
      </Fold>}
      <div className="flex flex-wrap gap-1" role="list" aria-label="Nhật hạn trong tháng">
        {flow.days.map(({ row, balances: dayBalances, diKhi: dayDiKhi }) => <button key={row.lunarDay} type="button" role="listitem"
          onClick={() => setReviewDate(row.solarDate)} title={`${row.solarDate.split('-').reverse().join('/')} · ${row.palaceName} · ${dayBalances.length} quan hệ${dayDiKhi.length ? ' · ngày ứng (nhận di khí)' : ''}`}
          className={`min-w-[3.4rem] rounded border px-1 py-0.5 text-left text-[11px] leading-tight ${row.lunarDay === lunarDay ? 'border-amber-300 bg-amber-500/15' : dayDiKhi.length ? 'border-rose-400/50' : dayBalances.length ? 'border-emerald-400/40' : 'border-white/10 opacity-70'}`}>
          <div className="font-semibold">{row.lunarDay}/{row.lunarMonth}{dayBalances.length ? <span className="ml-1 text-emerald-300">●{dayBalances.length}</span> : null}</div>
          <div>{row.palaceName}</div>
          {dayDiKhi.length > 0 && <div className="flex gap-0.5" title="Ngày ứng: cung Nhật hạn nhận di khí">{dayDiKhi.map((t, i) =>
            <span key={i} className="rounded-full px-1 text-[9px] font-bold text-slate-950" style={{ background: LETTER_COLORS[t.letter] }}>{t.letter}</span>)}</div>}</button>)}
      </div>
    </>)}
    <Fold id={daily ? 'cach-tinh-nhat-han' : 'cach-tinh-binh-hoanh'} className="text-xs" title="Cách tính" info={daily ? 'Sinh niên + Đại vận + Lưu niên + Nguyệt hạn, di khí, khuyết khí' : 'Sinh Hóa, Tự Hóa, Phi Hóa nhập, bổ khuyết'}>
    <p className="mt-1 opacity-75">{daily && 'Nhật hạn xét trong Nguyệt hạn, chịu tác động của Sinh niên + Đại vận + Lưu niên + Nguyệt hạn (sách: lưu niên là thiên, lưu nguyệt là địa, lưu nhật là nhân; Đại hạn làm trung gian). Nguyệt hạn di khí: cung đang mang Hóa phi theo can cung sang cung nào thì cung đó nhận di khí (viền nét đứt), là cung bị tác động; ngày ứng là ngày Nhật hạn rơi vào cung đó (viền đỏ). Cung Nhật hạn còn khuyết chữ nào thì nhận khí từ cung phi chữ đó vào, hoặc dị khí: can cung phi chữ đó ra để xem phạm vi. '}Mỗi cung gồm Sinh Hóa (và lớp đã chọn) cùng Tự Hóa; hai cung có Phi Hóa nối nhau thì cung nhận được cộng Hóa phi nhập.
      Vế thiếu Hóa nào sẽ bổ khuyết bằng Phi Hóa xuất cùng loại của chính can cung đó (viền trắng).</p>
    </Fold>

    <Fold id={daily ? 'so-do-nhat-han' : 'so-do-binh-hoanh'} defaultOpen={!daily} className="text-sm"
      title="Sơ đồ & bảng quan hệ bình hoành" info={`${shown.length} quan hệ${focusPalace !== null ? ` · lọc theo ${name(focusPalace)}` : ''}`}>
    <div className="mt-2 grid gap-3 lg:grid-cols-[480px_1fr]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[480px]" role="img" aria-label="Sơ đồ bình hoành theo Tứ Hóa">
        {shown.map((b, i) => { const [x1, y1] = center(b.left); const [x2, y2] = center(b.right);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={b.completed ? '#f2c66d' : '#7dd3a7'} strokeWidth={2} opacity={0.9} />; })}
        {flow && (today?.diKhi ?? []).map((t, i) => { const [x1, y1] = center(t.fromPalaceIndex!); const [x2, y2] = center(t.toPalaceIndex!);
          return <line key={'dk' + i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={LETTER_COLORS[t.letter]} strokeWidth={1.5} strokeDasharray="3 3" opacity={0.75} />; })}
        {(focusTerm?.origin === 'PHI_XUAT' || focusTerm?.origin === 'DI_KHI') && focusTerm.fromPalaceIndex !== null && focusTerm.toPalaceIndex !== null && (() => {
          const [x1, y1] = center(focusTerm.fromPalaceIndex); const [x2, y2] = center(focusTerm.toPalaceIndex);
          return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={LETTER_COLORS[focusTerm.letter]} strokeWidth={2.5} strokeDasharray="6 4" />; })()}
        {chart.palaces.map((palace) => { const [c, r] = RING[palace.index]; const active = focusPalace === palace.index;
          const isDay = dayPalace === palace.index;
          return <g key={palace.index} onClick={() => setFocusPalace(active ? (isDay ? -1 : null) : palace.index)} style={{ cursor: 'pointer' }} role="button" aria-label={`Cung ${palace.name}${isDay ? ' (Nhật hạn)' : ''}`}>
            <rect x={c * 120 + 6} y={r * 70 + 6} width={108} height={58} rx={8} fill={isDay ? 'rgba(242,198,109,.14)' : 'rgba(10,20,32,.9)'}
              stroke={active ? '#f2c66d' : linked.has(palace.index) ? '#9fb4c8' : 'rgba(255,255,255,.15)'} strokeWidth={active ? 2.5 : 1} />
            {isDay && <text x={c * 120 + 110} y={r * 70 + 18} textAnchor="end" fill="#f2c66d" fontSize="9">Nhật hạn</text>}
            <text x={c * 120 + 60} y={r * 70 + 30} textAnchor="middle" fill="#e8eef5" fontSize="12">{palace.name}</text>
            <text x={c * 120 + 60} y={r * 70 + 48} textAnchor="middle" fill="#9fb4c8" fontSize="10">{palace.stem} {palace.branch}</text>
          </g>; })}
        <text x={W / 2} y={H / 2 - 8} textAnchor="middle" fill="#9fb4c8" fontSize="11">Xanh: sẵn cân bằng · Vàng: bổ khuyết</text>
        <text x={W / 2} y={H / 2 + 10} textAnchor="middle" fill="#9fb4c8" fontSize="11">Bấm cung để lọc, bấm A·B·C·D để xem nguồn</text>
      </svg>
      <div className="space-y-2 text-sm">
        {focusTerm ? <div className="rounded border border-amber-500/30 p-2">
          <div className="flex justify-between"><strong style={{ color: LETTER_COLORS[focusTerm.letter] }}>{focusTerm.letter} · Hóa {focusTerm.type} ({focusTerm.star})</strong>
            <button type="button" onClick={() => setFocusTerm(null)} aria-label="Đóng">×</button></div>
          <div>{focusTerm.description}</div>
          <div className="text-xs opacity-80">Nguồn: {HOA_ORIGIN_LABELS[focusTerm.origin]}</div>
        </div> : <p className="opacity-70">{focusPalace === null ? 'Nhấn vào một cung để lọc các quan hệ của cung đó.' : `Đang lọc theo cung ${name(focusPalace)}.`}</p>}
      </div>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left"><th className="p-1">Vế trái</th><th className="p-1">Biểu thức</th><th className="p-1">Vế phải</th><th className="p-1">Biểu thức</th>
          <th className="p-1">Kiểu</th><th className="p-1">Ngày xét hạn</th></tr></thead>
        <tbody>{shown.map((b, i) => <tr key={i} className="align-top">
          <td className="p-1 font-semibold">{name(b.left)}</td>
          <td className="p-1"><Terms terms={b.leftTerms} /><ul className="mt-1 text-xs opacity-80">{b.leftTerms.map((t, k) => <li key={k}>{t.letter}: {t.description}</li>)}</ul></td>
          <td className="p-1 font-semibold">{name(b.right)}</td>
          <td className="p-1"><Terms terms={b.rightTerms} /><ul className="mt-1 text-xs opacity-80">{b.rightTerms.map((t, k) => <li key={k}>{t.letter}: {t.description}</li>)}</ul></td>
          <td className="p-1">{b.completed ? 'Bổ khuyết bằng Phi Hóa xuất' : 'Sẵn cân bằng'}
            <div className="text-xs opacity-80">{name(b.left)}: {b.text} = {name(b.right)}: {b.rightTerms.map((t) => t.letter).join(' + ')}</div></td>
          <td className="p-1">{reviewDate.split('-').reverse().join('/')}<div className="text-xs opacity-70">{lunarText}</div></td>
        </tr>)}
        {!shown.length && <tr><td colSpan={6} className="p-2 opacity-70">Không tìm thấy quan hệ bình hoành với các lớp Hóa đang chọn.</td></tr>}
        </tbody>
      </table>
    </div>
    </Fold>
  </section>;
}

function KhuyetKhiTable({ day, name }: { day: DailyBalanceDay; name: (index: number) => string }) {
  const palace = name(day.row.branchIndex);
  return <Fold id="khuyet-khi" className="rounded border border-sky-300/30 bg-sky-500/5 p-2 text-xs" title={`Khuyết khí & cân bằng tượng khí tại ${palace}`}
    info={day.khuyet.length ? `khuyết ${day.khuyet.map((k) => k.letter).join(', ')}` : 'đủ A·B·C·D'}>
    {!day.phapTuong && <p className="mt-1 opacity-80">Không có Tứ Hóa sinh niên lẫn Tự Hóa nên chưa có pháp tượng (sách tr.75).</p>}
    {!day.khuyet.length ? <p className="opacity-70">Đủ A·B·C·D, không khuyết khí.</p> : <div className="mt-1 overflow-x-auto"><table className="w-full">
      <thead><tr className="text-left">{['Khuyết', 'Nhận khí từ cung', 'Dị khí (can cung phi ra)', 'Dùng để cân bằng'].map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
      <tbody>{day.khuyet.map((k) => <tr key={k.letter} className="align-top">
        <td className="p-1"><span className="rounded-full px-1.5 font-semibold text-slate-950" style={{ background: LETTER_COLORS[k.letter] }}>{k.letter}</span> {k.type}</td>
        <td className="p-1">{k.nhan.length ? <ul>{k.nhan.map((n, i) => <li key={i}><strong>{name(n.fromPalaceIndex!)}</strong> ({n.star}){n.active ? ' · đang động trong tháng' : ''}</li>)}</ul> : <span className="opacity-60">Không cung nào phi {k.type} vào</span>}</td>
        <td className="p-1">{k.diKhi ? <>→ <strong>{name(k.diKhi.toPalaceIndex!)}</strong> ({k.diKhi.star}) · phạm vi</> : k.tuHoa ? 'Tự hóa tại cung' : '—'}</td>
        <td className="p-1">{k.chosen ? k.chosen.description : <span className="opacity-60">Không cân bằng được</span>}</td>
      </tr>)}</tbody>
    </table></div>}
  </Fold>;
}

const PHI_KHI_LEVEL: Record<string, string> = {
  sinh_nien: 'Phát tượng (gặp Hóa sinh niên, chất bất diệt)',
  van: 'Phát tượng (gặp Hóa vận)',
  none: 'Không phát tượng — chỉ là khí đi qua',
};

function PhiKhiTable({ day, name }: { day: DailyBalanceDay; name: (index: number) => string }) {
  const palace = name(day.row.branchIndex);
  const hits = day.phiKhi.filter((p) => p.level !== 'none').length;
  return <Fold id="phi-khi" defaultOpen className="rounded border border-amber-300/40 bg-amber-500/10 p-2 text-xs"
    title={`Nhật hạn phi khí · ${palace} ngày ${day.row.lunarDay}/${day.row.lunarMonth} âm`}
    info={`${day.phiKhi.filter((p) => !p.tuHoa).map((p) => `${p.flight.letter}→${name(p.flight.toPalaceIndex!)}`).join(', ')} · ${hits} cung phát tượng`}>

    <div className="mt-1 overflow-x-auto"><table className="w-full">
      <thead><tr className="text-left">{['Khí phi', 'Cung đích', 'Thể tại cung đích', 'Kết luận', 'Tượng'].map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
      <tbody>{day.phiKhi.map((p, i) => <tr key={i} className={`align-top ${p.level === 'none' ? 'opacity-60' : ''}`}>
        <td className="p-1"><span className="rounded-full px-1.5 font-semibold text-slate-950" style={{ background: LETTER_COLORS[p.flight.letter] }}>{p.flight.letter}</span> {p.flight.type} ({p.flight.star})</td>
        <td className="p-1 font-semibold">{p.tuHoa ? `Tự hóa tại ${palace}` : name(p.flight.toPalaceIndex!)}</td>
        <td className="p-1">{p.the.length ? <ul>{p.the.map((t, k) => <li key={k}>{t.letter}: {HOA_ORIGIN_LABELS[t.origin]} ({t.star})</li>)}</ul> : '—'}</td>
        <td className="p-1">{p.tuHoa ? 'Ly tâm, khí xuất ra ngoài' : PHI_KHI_LEVEL[p.level]}</td>
        <td className="p-1">{p.tuong.length ? <ul>{p.tuong.map((t, k) => <li key={k}><strong>{t.letters}</strong>: {t.text}</li>)}</ul> : '—'}</td>
      </tr>)}</tbody>
    </table></div>
    <p className="mt-1 opacity-60">Theo giáo trình Đại Hoa tr.58–60: khí phi là động, Hóa tại cung đích là tĩnh; động gặp tĩnh mới sinh hiện tượng. Hóa sinh niên mạnh hơn Hóa vận.</p>
  </Fold>;
}


