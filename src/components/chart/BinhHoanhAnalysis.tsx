import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  createBalanceTrace, deleteBalanceTrace, ensureSavedChart, findSavedChart, listBalanceTraces, MATCH_LABELS, updateBalanceTrace,
  type BalanceTrace, type MatchStatus,
} from '../../api/userData';
import {
  balanceTimeline, findNaturalBalances, HOA_LETTERS, incomingPhiHoa, tracePhiHoaChain, TRACE_END_LABELS, type TuHoaBalance,
} from '../../domain/binhHoanh';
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

/** Bình hoành nhân tạo: người dùng xác lập trạng thái khí; với cung mất cân bằng, truy vết đường Phi Hóa và lưu đối chiếu. */
export function ArtificialBalanceSection({ chart, reviewDate, setReviewDate, lunarText, modeSelect, solarToLunar }: {
  chart: NatalChart; reviewDate: string; setReviewDate: (value: string) => void; lunarText: string; modeSelect: React.ReactNode;
  solarToLunar: (d: number, m: number, y: number) => { lDay: number; lMonth: number; lYear: number; isLeap: boolean };
}) {
  const { authenticatedUser } = useApp();
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? '';
  const [palace, setPalace] = useState(chart.menhPalaceIndex);
  const [state, setState] = useState<'balanced' | 'unbalanced'>('unbalanced');
  const [type, setType] = useState<TransformationType>('Kỵ');
  const [eventImage, setEventImage] = useState('');
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<BalanceTrace[]>([]);
  const [message, setMessage] = useState('');
  const trace = useMemo(() => tracePhiHoaChain(chart, palace, type), [chart, palace, type]);
  const incoming = useMemo(() => incomingPhiHoa(chart, palace, type), [chart, palace, type]);
  const visited = [palace, ...trace.steps.map((s) => s.to)];

  const load = useCallback(async () => {
    if (!authenticatedUser) return;
    try {
      const saved = await findSavedChart(chart);
      setHistory(saved ? await listBalanceTraces({ chartId: saved.id }) : []);
    } catch { setHistory([]); }
  }, [authenticatedUser, chart]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!authenticatedUser) { setMessage('Đăng nhập để lưu kết quả.'); return; }
    try {
      const saved = await ensureSavedChart(chart, 'kham_thien');
      await createBalanceTrace(saved.id, {
        palaceIndex: palace, palaceName: name(palace), state, hoaType: type,
        steps: state === 'unbalanced' ? trace.steps : [], end: state === 'unbalanced' ? trace.end : null,
        solarDate: reviewDate, lunarDate: lunarOf(reviewDate, solarToLunar), eventImage, note,
      });
      setMessage('Đã lưu. Xem lại trong lịch ứng hạn để đối chiếu sự kiện thực tế.');
      setEventImage(''); setNote('');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Không lưu được.'); }
  };
  const patch = async (id: string, input: Partial<Pick<BalanceTrace, 'actualEvent' | 'match'>>) => {
    try { const row = await updateBalanceTrace(id, input); setHistory((rows) => rows.map((r) => (r.id === id ? row : r))); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không cập nhật được.'); }
  };
  const remove = async (id: string) => {
    if (!window.confirm('Xóa bản truy vết này?')) return;
    try { await deleteBalanceTrace(id); setHistory((rows) => rows.filter((r) => r.id !== id)); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không xóa được.'); }
  };

  const arrows: Arrow[] = state === 'unbalanced'
    ? [...trace.steps.map((s, i) => ({ from: s.from, to: s.to, color: TYPE_COLORS[type], label: `${i + 1}·${HOA_LETTERS[type]}` })),
      ...incoming.map((s) => ({ from: s.from, to: s.to, color: '#94a3b8', dashed: true }))]
    : [];

  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3 text-sm" aria-labelledby="binh-hoanh-nt">
    <h2 id="binh-hoanh-nt" className="font-semibold">Bình hoành nhân tạo</h2>
    <div className="flex flex-wrap items-end gap-3">{modeSelect}
      <label className="flex flex-col">Ngày xét hạn<input type="date" className={field} value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} /></label>
      <span className="pb-1 opacity-70">{lunarText}</span>
      <label className="flex flex-col">Cung<select className={field} value={palace} onChange={(e) => setPalace(Number(e.target.value))}>
        {chart.palaces.map((p) => <option key={p.index} value={p.index}>{p.name} ({p.stem} {p.branch})</option>)}</select></label>
      <fieldset className="flex gap-2 pb-1"><legend className="sr-only">Trạng thái khí</legend>
        {(['balanced', 'unbalanced'] as const).map((value) => <label key={value} className="flex items-center gap-1">
          <input type="radio" name="khi-state" checked={state === value} onChange={() => setState(value)} />{value === 'balanced' ? 'Cân bằng khí' : 'Mất cân bằng khí'}</label>)}
      </fieldset>
      {state === 'unbalanced' && <label className="flex flex-col">Loại Hóa<select className={field} value={type} onChange={(e) => setType(e.target.value as TransformationType)}>
        {TYPES.map((t) => <option key={t} value={t}>{HOA_LETTERS[t]} · {t}</option>)}</select></label>}
    </div>
    <p className="opacity-70">Trạng thái khí do bạn xác lập; hệ thống không tự kết luận cung nào mất cân bằng. Đường truy vết đi theo Phi Hóa cùng loại của Can mỗi cung nhận khí, dừng khi gặp Tự Hóa hoặc quay lại cung đã đi qua.</p>
    <div className="grid gap-3 lg:grid-cols-[minmax(0,560px)_1fr]">
      <div><PalaceRing chart={chart} title="Sơ đồ đường đi của khí" arrows={arrows} highlight={state === 'unbalanced' ? visited : [palace]} onPick={setPalace} />
        {state === 'unbalanced' && <p className="text-xs opacity-70">Mũi tên màu: đường khí phát ra (đánh số theo bước) · mũi tên xám gạch: các cung phi {type} vào {name(palace)}.</p>}</div>
      <div className="space-y-2">
        {state === 'unbalanced' ? <>
          <ol className="list-decimal space-y-1 pl-5">{trace.steps.map((s, i) => <li key={i}>{s.description}</li>)}</ol>
          <p><strong>Kết thúc:</strong> {TRACE_END_LABELS[trace.end]}</p>
          <p className="text-xs opacity-80"><strong>Khí đi vào {name(palace)}:</strong> {incoming.length ? incoming.map((s) => s.description).join('; ') : `không cung nào phi ${type} vào`}</p>
        </> : <p>{name(palace)} được xác lập cân bằng khí; không truy vết.</p>}
        <label className="flex flex-col">Tượng sự kiện<textarea className={field} rows={2} value={eventImage} onChange={(e) => setEventImage(e.target.value)} placeholder="Ví dụ: khí Kỵ từ Phu Thê chuyển về Mệnh…" /></label>
        <label className="flex flex-col">Ghi chú<input className={field} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button type="button" onClick={save} className="rounded bg-amber-400 px-3 py-1 font-semibold text-slate-950">Lưu kết quả ngày {reviewDate}</button>
        {message && <p role="status" className="text-xs">{message}</p>}
      </div>
    </div>
    {history.length > 0 && <div className="overflow-auto">
      <h3 className="font-semibold">Đã lưu để đối chiếu</h3>
      <table className="w-full text-xs"><thead><tr className="text-left opacity-70"><th className="p-1">Ngày</th><th>Cung · trạng thái</th><th>Đường khí</th><th>Tượng</th><th>Sự kiện thực tế</th><th>Đối chiếu</th><th /></tr></thead>
        <tbody>{history.map((row) => <tr key={row.id} className="border-t border-white/10 align-top">
          <td className="p-1 whitespace-nowrap">{row.solarDate}<div className="opacity-60">âm {row.lunarDate.day}/{row.lunarDate.month}/{row.lunarDate.year}</div></td>
          <td>{row.palaceName} · {row.state === 'balanced' ? 'cân bằng' : `mất cân bằng (${row.hoaType})`}</td>
          <td>{row.steps.length ? [row.steps[0].from, ...row.steps.map((s) => s.to)].map(name).join(' → ') : '—'}</td>
          <td>{row.eventImage || '—'}</td>
          <td><input className={field + ' w-40'} defaultValue={row.actualEvent} onBlur={(e) => e.target.value !== row.actualEvent && patch(row.id, { actualEvent: e.target.value })} placeholder="Điền sau khi xảy ra" /></td>
          <td><select className={field} value={row.match} onChange={(e) => patch(row.id, { match: e.target.value as MatchStatus })}>
            {(Object.keys(MATCH_LABELS) as MatchStatus[]).map((m) => <option key={m} value={m}>{MATCH_LABELS[m]}</option>)}</select></td>
          <td><button type="button" onClick={() => remove(row.id)} className="text-rose-300">Xóa</button></td>
        </tr>)}</tbody></table>
    </div>}
  </section>;
}
