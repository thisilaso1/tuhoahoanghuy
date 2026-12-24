import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  createBalanceTrace, deleteBalanceTrace, ensureSavedChart, findSavedChart, listBalanceTraces, MATCH_LABELS, updateBalanceTrace,
  type BalanceTrace, type MatchStatus,
} from '../../api/userData';
import {
  balanceTimeline, findArtificialBalances, findNaturalBalances, HOA_LETTERS, monthLimitPalace, type ArtificialBalance, type HoaTerm, type TuHoaBalance,
} from '../../domain/binhHoanh';
import type { MonthlyLimitMethod } from '../../domain/annualLimits';
import type { NatalChart, TransformationType } from '../../domain/types';

// Traditional 4×4 ring: palace (branch) index -> [column, row].
const RING: Record<number, [number, number]> = {
  5: [0, 0], 6: [1, 0], 7: [2, 0], 8: [3, 0], 4: [0, 1], 9: [3, 1], 3: [0, 2], 10: [3, 2], 2: [0, 3], 1: [1, 3], 0: [2, 3], 11: [3, 3],
};
const TYPES: TransformationType[] = ['Lộc', 'Quyền', 'Khoa', 'Kỵ'];
const TYPE_COLORS: Record<TransformationType, string> = { Lộc: '#34c58a', Quyền: '#e7b23c', Khoa: '#3f7fd8', Kỵ: '#e2546c' };
const W = 480, H = 280;
const center = (index: number) => { const [c, r] = RING[index]; return [c * 120 + 60, r * 70 + 35] as const; };
const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';

export interface Arrow { from: number; to: number; color: string; label?: string; dashed?: boolean }

/** 12-palace ring with arrows (khí đi từ cung phát sang cung nhận) and plain links. */
export function PalaceRing({ chart, arrows, links = [], highlight = [], onPick, title }: {
  chart: NatalChart; arrows: Arrow[]; links?: Array<{ a: number; b: number; color: string }>; highlight?: number[];
  onPick?: (index: number) => void; title: string;
}) {
  const colors = [...new Set(arrows.map((a) => a.color))];
  return <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[560px]" role="img" aria-label={title}>
    <defs>{colors.map((color) => <marker key={color} id={'arrow-' + color.slice(1)} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill={color} /></marker>)}</defs>
    {chart.palaces.map((palace) => { const [c, r] = RING[palace.index]; const on = highlight.includes(palace.index);
      return <g key={palace.index} onClick={() => onPick?.(palace.index)} className={onPick ? 'cursor-pointer' : ''}>
        <rect x={c * 120 + 6} y={r * 70 + 6} width={108} height={58} rx={6} fill={on ? 'rgba(231,178,60,.18)' : 'rgba(255,255,255,.04)'} stroke={on ? '#e7b23c' : 'rgba(255,255,255,.25)'} />
        <text x={c * 120 + 60} y={r * 70 + 30} textAnchor="middle" fontSize="13" fill="currentColor">{palace.name}</text>
        <text x={c * 120 + 60} y={r * 70 + 47} textAnchor="middle" fontSize="10" opacity=".6" fill="currentColor">{palace.stem} {palace.branch}</text>
      </g>; })}
    {links.map((l, i) => { const [x1, y1] = center(l.a); const [x2, y2] = center(l.b);
      return <line key={'l' + i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={l.color} strokeWidth={2} opacity={0.8} />; })}
    {arrows.map((a, i) => {
      const [x1, y1] = center(a.from);
      if (a.from === a.to) { // Tự Hóa: vòng nhỏ tại cung
        return <g key={'a' + i}><path d={`M${x1 + 30},${y1 - 22} a12,12 0 1,1 14,10`} fill="none" stroke={a.color} strokeWidth={2} markerEnd={`url(#arrow-${a.color.slice(1)})`} />
          {a.label && <text x={x1 + 50} y={y1 - 26} fontSize="11" fill={a.color}>{a.label}</text>}</g>;
      }
      const [x2, y2] = center(a.to); const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const sx = x1 + (x2 - x1) / len * 26, sy = y1 + (y2 - y1) / len * 20, ex = x2 - (x2 - x1) / len * 30, ey = y2 - (y2 - y1) / len * 22;
      return <g key={'a' + i}><line x1={sx} y1={sy} x2={ex} y2={ey} stroke={a.color} strokeWidth={2.5} strokeDasharray={a.dashed ? '6 4' : undefined} markerEnd={`url(#arrow-${a.color.slice(1)})`} />
        {a.label && <text x={(sx + ex) / 2 + 4} y={(sy + ey) / 2 - 4} fontSize="11" fontWeight="700" fill={a.color}>{a.label}</text>}</g>;
    })}
  </svg>;
}

const balanceLinks = (balances: TuHoaBalance[]) => balances.map((b) => ({ a: b.left, b: b.right, color: b.completed ? '#e7b23c' : '#34c58a' }));
const balanceArrows = (balances: TuHoaBalance[]): Arrow[] => balances.flatMap((b) => [...b.leftTerms, ...b.rightTerms]
  .filter((t) => t.origin === 'PHI_XUAT' && t.fromPalaceIndex !== null && t.toPalaceIndex !== null)
  .map((t) => ({ from: t.fromPalaceIndex!, to: t.toPalaceIndex!, color: TYPE_COLORS[t.type], label: HOA_LETTERS[t.type], dashed: true })));

/** Bình hoành tự nhiên: cấu trúc gốc của lá số và các năm trong đời xuất hiện quan hệ mới (thêm Đại hạn + Lưu niên). */
export function NaturalBalanceSection({ chart, modeSelect }: { chart: NatalChart; modeSelect: React.ReactNode }) {
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? '';
  const natural = useMemo(() => findNaturalBalances(chart), [chart]);
  const [toAge, setToAge] = useState(90);
  const timeline = useMemo(() => balanceTimeline(chart, { toAge }), [chart, toAge]);
  const [year, setYear] = useState<number | null>(null);
  const shown = year === null ? natural : timeline.find((m) => m.lunarYear === year)?.balances ?? [];
  const equation = (b: TuHoaBalance) => `${name(b.left)}: ${b.text} = ${name(b.right)}: ${b.text}`;
  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3 text-sm" aria-labelledby="binh-hoanh-tn">
    <h2 id="binh-hoanh-tn" className="font-semibold">Bình hoành tự nhiên</h2>
    <div className="flex flex-wrap items-end gap-3">{modeSelect}
      <label className="flex flex-col">Xét đến tuổi<input type="number" min={10} max={120} className={field + ' w-20'} value={toAge} onChange={(e) => setToAge(Math.max(10, Math.min(120, Number(e.target.value) || 90)))} /></label></div>
    <p className="opacity-70">Cấu trúc gốc lấy Sinh Hóa, Tự Hóa và Phi Hóa của lá số. Mốc thời gian: mỗi năm âm lịch thêm Hóa Đại hạn và Lưu niên; chỉ ghi quan hệ chưa có trong cấu trúc gốc.</p>
    <div className="grid gap-3 lg:grid-cols-[minmax(0,560px)_1fr]">
      <div><PalaceRing chart={chart} title="Sơ đồ bình hoành tự nhiên" links={balanceLinks(shown)} arrows={balanceArrows(shown)} highlight={shown.flatMap((b) => [b.left, b.right])} />
        <p className="text-xs opacity-70">{year === null ? 'Đang xem cấu trúc gốc' : `Đang xem năm ${year}`} · xanh: sẵn cân bằng · vàng: bổ khuyết bằng Phi Hóa xuất (mũi tên gạch).</p></div>
      <div className="space-y-2">
        <button type="button" onClick={() => setYear(null)} className={`w-full rounded border p-2 text-left ${year === null ? 'border-amber-300' : 'border-white/15'}`}>
          <strong>Cấu trúc gốc</strong> · {natural.length} quan hệ
          {natural.map((b, i) => <div key={i} className="font-mono text-xs">{equation(b)}{b.completed ? ' (bổ khuyết)' : ''}</div>)}
          {!natural.length && <div className="text-xs opacity-70">Lá số gốc chưa có quan hệ bình hoành.</div>}
        </button>
        <div className="max-h-80 overflow-auto rounded border border-white/10">
          <table className="w-full text-xs"><thead><tr className="text-left opacity-70"><th className="p-1">Năm</th><th>Tuổi</th><th>Phương trình mới</th></tr></thead>
            <tbody>{timeline.map((m) => <tr key={m.lunarYear} onClick={() => setYear(m.lunarYear)} className={`cursor-pointer border-t border-white/10 ${year === m.lunarYear ? 'bg-amber-500/15' : ''}`}>
              <td className="p-1 whitespace-nowrap">{m.lunarYear} {m.canChi}</td><td>{m.age}</td>
              <td>{m.balances.map((b, i) => <div key={i} className="font-mono">{equation(b)}</div>)}</td></tr>)}</tbody></table>
          {!timeline.length && <p className="p-2 opacity-70">Không có mốc mới đến tuổi {toAge}.</p>}
        </div>
      </div>
    </div>
  </section>;
}

const lunarOf = (iso: string, solarToLunar: (d: number, m: number, y: number) => { lDay: number; lMonth: number; lYear: number; isLeap: boolean }) => {
  const [y, m, d] = iso.split('-').map(Number);
  const lunar = solarToLunar(d, m, y);
  return { day: lunar.lDay, month: lunar.lMonth, year: lunar.lYear, isLeap: lunar.isLeap };
};

const LETTER_BG: Record<string, string> = { A: '#34c58a', B: '#e7b23c', C: '#3f7fd8', D: '#e2546c' };
function Chips({ terms }: { terms: HoaTerm[] }) {
  return <span className="inline-flex flex-wrap gap-1">{terms.map((t, i) => <span key={i} title={t.description}
    className="inline-grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold text-slate-950"
    style={{ background: LETTER_BG[t.letter], boxShadow: t.origin === 'PHI_XUAT' ? '0 0 0 2px #fff' : undefined }}>{t.letter}</span>)}</span>;
}

/** Bình hoành nhân tạo trong tháng: cung Nguyệt hạn phi Hóa sang cung nhận khí; cung nhận khí phi khí đi tạo cân bằng. */
export function ArtificialBalanceSection({ chart, reviewDate, setReviewDate, lunarText, modeSelect, solarToLunar, monthlyMethod = 'tieu_han' }: {
  chart: NatalChart; reviewDate: string; setReviewDate: (value: string) => void; lunarText: string; modeSelect: React.ReactNode;
  solarToLunar: (d: number, m: number, y: number) => { lDay: number; lMonth: number; lYear: number; isLeap: boolean };
  monthlyMethod?: MonthlyLimitMethod;
}) {
  const { authenticatedUser } = useApp();
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? '';
  const lunar = useMemo(() => { try { return lunarOf(reviewDate, solarToLunar); } catch { return null; } }, [reviewDate, solarToLunar]);
  const computed = useMemo(() => {
    if (!lunar || lunar.isLeap) return null;
    try {
      return { month: monthLimitPalace(chart, lunar.year, lunar.month, monthlyMethod), balances: findArtificialBalances(chart, lunar.year, lunar.month, monthlyMethod) };
    } catch { return null; }
  }, [chart, lunar, monthlyMethod]);
  const [focus, setFocus] = useState(0);
  const [eventImage, setEventImage] = useState('');
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<BalanceTrace[]>([]);
  const [message, setMessage] = useState('');
  useEffect(() => setFocus(0), [computed]);
  const selected: ArtificialBalance | undefined = computed?.balances[focus];
  const equation = (b: ArtificialBalance) => `${name(b.receiver)}: ${b.text} = ${name(b.partner)}: ${b.rightTerms.map((t) => t.letter).join(' + ')}`;

  const load = useCallback(async () => {
    if (!authenticatedUser) return;
    try { const saved = await findSavedChart(chart); setHistory(saved ? await listBalanceTraces({ chartId: saved.id }) : []); }
    catch { setHistory([]); }
  }, [authenticatedUser, chart]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!selected || !lunar) return;
    if (!authenticatedUser) { setMessage('Đăng nhập để lưu kết quả.'); return; }
    const step = (t: HoaTerm) => ({ from: t.fromPalaceIndex!, to: t.toPalaceIndex!, type: t.type, star: t.star,
      stem: chart.palaces.find((p) => p.index === t.fromPalaceIndex)!.stem, mode: 'flying' as const, description: t.description });
    try {
      const saved = await ensureSavedChart(chart, 'kham_thien');
      await createBalanceTrace(saved.id, {
        palaceIndex: selected.receiver, palaceName: name(selected.receiver), state: 'balanced', hoaType: selected.received[0].type,
        steps: [...selected.received.map(step), ...selected.emitted.map(step)], end: null,
        monthPalaceIndex: selected.monthPalace, equation: equation(selected),
        solarDate: reviewDate, lunarDate: lunar, eventImage, note,
      });
      setMessage('Đã lưu. Điền sự kiện thực tế ở bảng bên dưới hoặc trong Lịch ứng hạn.');
      setEventImage(''); setNote('');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Không lưu được.'); }
  };
  const patch = async (id: string, input: Partial<Pick<BalanceTrace, 'actualEvent' | 'match'>>) => {
    try { const row = await updateBalanceTrace(id, input); setHistory((rows) => rows.map((r) => (r.id === id ? row : r))); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không cập nhật được.'); }
  };
  const remove = async (id: string) => {
    if (!window.confirm('Xóa bản ghi này?')) return;
    try { await deleteBalanceTrace(id); setHistory((rows) => rows.filter((r) => r.id !== id)); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không xóa được.'); }
  };

  const arrows: Arrow[] = selected ? [
    ...selected.received.map((t) => ({ from: t.fromPalaceIndex!, to: t.toPalaceIndex!, color: TYPE_COLORS[t.type], label: `1·${t.letter}` })),
    ...selected.emitted.map((t) => ({ from: t.fromPalaceIndex!, to: t.toPalaceIndex!, color: TYPE_COLORS[t.type], label: `2·${t.letter}`, dashed: true })),
  ] : [];

  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3 text-sm" aria-labelledby="binh-hoanh-nt">
    <h2 id="binh-hoanh-nt" className="font-semibold">Bình hoành nhân tạo trong tháng</h2>
    <div className="flex flex-wrap items-end gap-3">{modeSelect}
      <label className="flex flex-col">Ngày xét hạn<input type="date" className={field} value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} /></label>
      <span className="pb-1 opacity-70">{lunarText}</span>
      {computed && <span className="pb-1">Nguyệt hạn: <strong>{name(computed.month)}</strong> ({chart.palaces.find((p) => p.index === computed.month)?.stem})</span>}
    </div>
    <p className="opacity-70">Cung Nguyệt hạn phi Hóa sang cung nhận khí. Cung nhận khí gồm Hóa nhận từ cung Nguyệt hạn + Lưu niên + Sinh Hóa tại cung; sau đó cung này phi khí đi.
      Hóa phi đi tính cho cả hai vế (cung phát và cung nhận). Hai vế cùng chữ A/B/C/D thì thành bình hoành nhân tạo.</p>
    {!computed ? <p>{lunar?.isLeap ? 'Chưa có quy tắc Nguyệt hạn cho tháng nhuận.' : 'Chọn ngày xét hạn hợp lệ.'}</p> : <>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,560px)_1fr]">
        <div><PalaceRing chart={chart} title="Sơ đồ bình hoành nhân tạo" arrows={arrows}
          links={selected ? [{ a: selected.receiver, b: selected.partner, color: '#e7b23c' }] : []}
          highlight={selected ? [selected.monthPalace, selected.receiver, selected.partner] : [computed.month]} />
          <p className="text-xs opacity-70">Mũi tên 1 (liền): cung Nguyệt hạn phi Hóa sang cung nhận khí · mũi tên 2 (gạch): cung nhận khí phi khí đi · vạch vàng: hai vế bình hoành.</p></div>
        <div className="space-y-2">
          {computed.balances.length === 0 && <p>Tháng này chưa có bình hoành nhân tạo.</p>}
          {computed.balances.map((b, i) => <button type="button" key={i} onClick={() => setFocus(i)}
            className={`block w-full rounded border p-2 text-left ${i === focus ? 'border-amber-300 bg-amber-500/10' : 'border-white/15'}`}>
            <div className="font-mono font-semibold">{equation(b)}</div>
            <div className="mt-1 grid gap-1 text-xs sm:grid-cols-2">
              <div><strong>{name(b.receiver)}</strong> <Chips terms={b.leftTerms} />
                {b.leftTerms.map((t, k) => <div key={k} className="opacity-80">{t.letter}: {t.description}</div>)}</div>
              <div><strong>{name(b.partner)}</strong> <Chips terms={b.rightTerms} />
                {b.rightTerms.map((t, k) => <div key={k} className="opacity-80">{t.letter}: {t.description}</div>)}</div>
            </div>
          </button>)}
          {selected && <>
            <label className="flex flex-col">Tượng sự kiện<textarea className={field} rows={2} value={eventImage} onChange={(e) => setEventImage(e.target.value)}
              placeholder={`Ví dụ: ${name(selected.monthPalace)} đưa Lộc vào ${name(selected.receiver)}, ${name(selected.receiver)} chuyển khí sang ${name(selected.partner)}…`} /></label>
            <label className="flex flex-col">Ghi chú<input className={field} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <button type="button" onClick={save} className="rounded bg-amber-400 px-3 py-1 font-semibold text-slate-950">Lưu kết quả ngày {reviewDate}</button>
          </>}
          {message && <p role="status" className="text-xs">{message}</p>}
        </div>
      </div>
    </>}
    {history.length > 0 && <div className="overflow-auto">
      <h3 className="font-semibold">Đã lưu để đối chiếu</h3>
      <table className="w-full text-xs"><thead><tr className="text-left opacity-70"><th className="p-1">Ngày</th><th>Phương trình</th><th>Đường khí</th><th>Tượng</th><th>Sự kiện thực tế</th><th>Đối chiếu</th><th /></tr></thead>
        <tbody>{history.map((row) => <tr key={row.id} className="border-t border-white/10 align-top">
          <td className="p-1 whitespace-nowrap">{row.solarDate}<div className="opacity-60">âm {row.lunarDate.day}/{row.lunarDate.month}/{row.lunarDate.year}</div></td>
          <td className="font-mono">{row.equation || row.palaceName}</td>
          <td>{row.steps.map((s) => `${name(s.from)} → ${name(s.to)} (${HOA_LETTERS[s.type]})`).join('; ') || '—'}</td>
          <td>{row.eventImage || '—'}</td>
          <td><input className={field + ' w-40'} defaultValue={row.actualEvent} onBlur={(e) => e.target.value !== row.actualEvent && patch(row.id, { actualEvent: e.target.value })} placeholder="Điền sau khi xảy ra" /></td>
          <td><select className={field} value={row.match} onChange={(e) => patch(row.id, { match: e.target.value as MatchStatus })}>
            {(Object.keys(MATCH_LABELS) as MatchStatus[]).map((m) => <option key={m} value={m}>{MATCH_LABELS[m]}</option>)}</select></td>
          <td><button type="button" onClick={() => remove(row.id)} className="text-rose-300">Xóa</button></td>
        </tr>)}</tbody></table>
    </div>}
  </section>;
}
