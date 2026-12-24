import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  createPalaceScore, deletePalaceScore, ensureSavedChart, findSavedChart, listPalaceScores, updatePalaceScore,
  type PalaceScore,
} from '../../api/userData';
import {
  addSelfTransformations, detectSelfTransformations, effectiveValue, relabel, summarizeScore,
  type ScoreComponent, type ScoreSummary,
} from '../../domain/palaceScore';
import { solarToLunar } from '../../domain/lunarCalendar';
import type { NatalChart } from '../../domain/types';

const pad = (value: number) => String(value).padStart(2, '0');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const lunarOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const lunar = solarToLunar(d, m, y);
  return { day: lunar.lDay, month: lunar.lMonth, year: lunar.lYear, isLeap: lunar.isLeap };
};
const newComponent = (): ScoreComponent => ({ key: '', name: '', note: '', value: 0, sign: 1, weight: 1, source: 'manual' });

/** Bảng tổng hợp điểm Phi Hóa theo cung: A, B, C… components, Tự Hóa detection, totals and saved history. */
export function PalaceScoreBoard({ chart }: { chart: NatalChart }) {
  const { authenticatedUser } = useApp();
  const [palaceIndex, setPalaceIndex] = useState(() => chart.palaces.find((p) => p.name === 'Mệnh')?.index ?? 0);
  const [solarDate, setSolarDate] = useState(todayIso());
  const [components, setComponents] = useState<ScoreComponent[]>([]);
  const [note, setNote] = useState('');
  const [summary, setSummary] = useState<ScoreSummary | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [history, setHistory] = useState<PalaceScore[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const palace = chart.palaces.find((p) => p.index === palaceIndex) ?? chart.palaces[0];
  const lunar = useMemo(() => { try { return lunarOf(solarDate); } catch { return null; } }, [solarDate]);

  const loadHistory = useCallback(async () => {
    if (!authenticatedUser) return;
    try {
      const saved = await findSavedChart(chart);
      setHistory(saved ? await listPalaceScores({ chartId: saved.id, palaceIndex }) : []);
    } catch { setHistory([]); }
  }, [authenticatedUser, chart, palaceIndex]);
  useEffect(() => { void loadHistory(); }, [loadHistory]);

  const resetEditor = () => { setComponents([]); setNote(''); setSummary(null); setEditingId(null); };
  const changePalace = (index: number) => { setPalaceIndex(index); resetEditor(); };
  const update = (index: number, change: Partial<ScoreComponent>) => {
    setComponents((list) => list.map((c, i) => (i === index ? { ...c, ...change } : c)));
    setSummary(null);
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi, vui lòng thử lại.'); }
    finally { setBusy(false); }
  };

  const detect = () => {
    const detected = detectSelfTransformations(chart, palaceIndex);
    const next = addSelfTransformations(components, detected);
    const added = next.length - components.length;
    setComponents(next); setSummary(null);
    setMessage(detected.length ? (added ? `Đã thêm ${added} Tự Hóa của cung ${palace.name}.` : 'Các Tự Hóa đã có trong bảng, không thêm trùng.')
      : `Cung ${palace.name} không có Tự Hóa.`);
  };
  const save = () => run(async () => {
    if (!lunar) throw new Error('Ngày xét hạn không hợp lệ.');
    const input = { palaceIndex, palaceName: palace.name, solarDate, lunarDate: lunar, components: relabel(components), note: note.trim() };
    const saved = editingId ? await updatePalaceScore(editingId, input)
      : await createPalaceScore((await ensureSavedChart(chart, 'kham_thien')).id, input);
    setEditingId(saved.id);
    setSummary({ formula: saved.formula, numeric: saved.numeric, total: saved.total });
    setMessage(editingId ? 'Đã cập nhật bản tính điểm.' : 'Đã lưu bản tính điểm (xem lại trong lịch sử và trên Lịch ứng hạn).');
    await loadHistory();
  });
  const open = (score: PalaceScore) => {
    setEditingId(score.id); setSolarDate(score.solarDate); setComponents(score.components); setNote(score.note);
    setSummary({ formula: score.formula, numeric: score.numeric, total: score.total }); setMessage(`Đang sửa bản tính ngày ${score.solarDate.split('-').reverse().join('/')}.`);
  };
  const remove = (score: PalaceScore) => run(async () => {
    if (!window.confirm('Xóa bản tính điểm này?')) return;
    await deletePalaceScore(score.id);
    if (editingId === score.id) resetEditor();
    await loadHistory();
  });

  const field = 'w-full rounded border border-white/20 bg-transparent p-1 text-sm';
  const lunarText = lunar ? `âm ${lunar.day}/${lunar.month}${lunar.isLeap ? ' nhuận' : ''}/${lunar.year}` : 'ngày không hợp lệ';

  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3" aria-labelledby="palace-score-title">
    <h2 id="palace-score-title" className="font-semibold">Bảng tổng hợp điểm Phi Hóa theo cung</h2>
    <div className="flex flex-wrap items-end gap-2 text-sm">
      <label className="flex flex-col">Cung
        <select className={field} value={palaceIndex} onChange={(e) => changePalace(Number(e.target.value))}>
          {chart.palaces.map((p) => <option key={p.index} value={p.index}>{p.name} ({p.stem} {p.branch})</option>)}
        </select></label>
      <label className="flex flex-col">Ngày xét hạn (dương lịch)
        <input className={field} type="date" value={solarDate} onChange={(e) => { setSolarDate(e.target.value); setSummary(null); }} /></label>
      <span className="pb-1">{lunarText}</span>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left"><th className="p-1">Biến</th><th className="p-1">Thành phần</th><th className="p-1">Ghi chú</th>
          <th className="p-1">Giá trị</th><th className="p-1">Dấu</th><th className="p-1">Trọng số</th><th className="p-1">Nguồn</th><th className="p-1" /></tr></thead>
        <tbody>{components.map((c, index) => <tr key={index}>
          <td className="p-1 font-semibold">{c.key}</td>
          <td className="p-1"><input className={field} value={c.name} placeholder="Tên thành phần" onChange={(e) => update(index, { name: e.target.value })} /></td>
          <td className="p-1"><input className={field} value={c.note} onChange={(e) => update(index, { note: e.target.value })} /></td>
          <td className="p-1"><input className={field + ' w-20'} type="number" step="0.5" value={c.value} onChange={(e) => update(index, { value: Number(e.target.value) })} /></td>
          <td className="p-1"><select className={field} value={c.sign} aria-label={`Dấu ${c.key}`} onChange={(e) => update(index, { sign: Number(e.target.value) as 1 | -1 })}>
            <option value={1}>+ cộng</option><option value={-1}>− trừ</option></select></td>
          <td className="p-1"><input className={field + ' w-16'} type="number" min="0" step="0.5" value={c.weight} onChange={(e) => update(index, { weight: Number(e.target.value) })} /></td>
          <td className="p-1 text-xs">{c.source === 'tu_hoa' ? (c.tuHoa?.mode === 'ly_tam' ? 'Tự Hóa ly tâm' : 'Tự Hóa hướng tâm') : 'Nhập tay'}</td>
          <td className="p-1"><button type="button" className="text-red-300" aria-label={`Xóa ${c.key}`}
            onClick={() => { setComponents((list) => relabel(list.filter((_, i) => i !== index))); setSummary(null); }}>Xóa</button></td>
        </tr>)}
        {!components.length && <tr><td colSpan={8} className="p-2 text-sm opacity-70">Chưa có thành phần. Thêm thủ công hoặc nhận diện Tự Hóa của cung.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="flex flex-wrap gap-2 text-sm">
      <button type="button" onClick={() => { setComponents((list) => relabel([...list, newComponent()])); setSummary(null); }}
        className="rounded border border-amber-900/40 px-3 py-1">+ Thêm thành phần</button>
      <button type="button" onClick={detect} className="rounded border border-amber-900/40 px-3 py-1">Nhận diện Tự Hóa của cung</button>
      <button type="button" disabled={!components.length} onClick={() => setSummary(summarizeScore(palace.name, components))}
        className="rounded-lg bg-amber-200 px-3 py-1 font-semibold text-slate-950 disabled:opacity-40">Tổng hợp điểm</button>
    </div>
    {summary && <div className="rounded-lg border border-amber-500/30 p-2 text-sm" aria-live="polite">
      <div>Dạng chữ: <strong>{summary.formula}</strong></div>
      <div>Dạng số: <strong>{summary.numeric}</strong></div>
      <div className="text-xs opacity-70">Giá trị trong dạng số = giá trị × trọng số; tổng {String(summary.total).replace('-', '−')} điểm.</div>
    </div>}
    <label className="flex flex-col text-sm">Ghi chú bản tính<input className={field} value={note} maxLength={4000} onChange={(e) => setNote(e.target.value)} /></label>
    {authenticatedUser ? <div className="flex flex-wrap gap-2 text-sm">
      <button type="button" disabled={busy || !components.length || !lunar} onClick={save}
        className="rounded-lg bg-amber-200 px-3 py-1 font-semibold text-slate-950 disabled:opacity-40">{editingId ? 'Cập nhật bản tính' : 'Lưu bản tính'}</button>
      {editingId && <button type="button" onClick={() => { resetEditor(); setMessage('Bản tính mới.'); }} className="rounded border border-white/20 px-3 py-1">Bản tính mới</button>}
    </div> : <p className="text-sm">Đăng nhập để lưu bản tính điểm và xem lịch sử.</p>}
    {message && <p role="status" className="text-sm">{message}</p>}

    {authenticatedUser && <details open={history.length > 0}>
      <summary className="cursor-pointer text-sm font-semibold">Lịch sử tính điểm cung {palace.name} ({history.length})</summary>
      <ul className="mt-2 space-y-1 text-sm">{history.map((score) => <li key={score.id} className={`rounded border p-2 ${score.id === editingId ? 'border-amber-300' : 'border-white/10'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{score.solarDate.split('-').reverse().join('/')} (âm {score.lunarDate.day}/{score.lunarDate.month}/{score.lunarDate.year}) · <strong>{score.total} điểm</strong></span>
          <span className="flex gap-2">
            <button type="button" onClick={() => open(score)} className="rounded border border-amber-900/40 px-2">Xem / sửa</button>
            <button type="button" disabled={busy} onClick={() => remove(score)} className="rounded border border-red-400/40 px-2 text-red-300">Xóa</button>
          </span>
        </div>
        <div className="text-xs opacity-80">{score.formula} · {score.numeric}{score.note ? ' · ' + score.note : ''}</div>
      </li>)}</ul>
    </details>}
    <p className="text-xs opacity-60">Tự Hóa lấy từ dữ liệu Phi Hóa hiện có (ly tâm: thoát khí, mặc định trừ; hướng tâm từ cung đối: bổ sung khí, mặc định cộng). Hiệu lực = giá trị × trọng số; {components.length ? `tổng hiện tại ${String(Math.round(components.reduce((s, c) => s + c.sign * effectiveValue(c), 0) * 100) / 100).replace('-', '−')} điểm` : 'chưa có thành phần'}.</p>
  </section>;
}
