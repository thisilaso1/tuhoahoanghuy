import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  createChartPrediction, deleteChartPrediction, ensureSavedChart, findSavedChart, listChartPredictions, updateChartPrediction,
  MATCH_LABELS, PREDICTION_SCOPE_LABELS,
  type ChartPrediction, type ChartPredictionInput, type ChartSchool, type MatchStatus, type PredictionScope,
} from '../../api/userData';
import type { NatalChart } from '../../domain/types';

const blank = (year: number): ChartPredictionInput => ({
  title: '', topic: '', scope: 'tong_quat', palaceIndex: null, palaceName: '',
  targetYear: year, targetMonth: null, targetDate: null, content: '', note: '',
});
const fromRow = (row: ChartPrediction): ChartPredictionInput => ({
  title: row.title, topic: row.topic, scope: row.scope, palaceIndex: row.palaceIndex, palaceName: row.palaceName,
  targetYear: row.targetYear, targetMonth: row.targetMonth, targetDate: row.targetDate, content: row.content, note: row.note,
});
const periodText = (p: ChartPrediction) => {
  if (p.scope === 'tong_quat') return '';
  if (p.scope === 'nhat_han') return p.targetDate ? p.targetDate.split('-').reverse().join('/') : '';
  if (p.scope === 'nguyet_han') return [p.targetMonth && `tháng ${p.targetMonth}`, p.targetYear].filter(Boolean).join('/');
  return p.targetYear ? String(p.targetYear) : '';
};

/** Luận đoán của lá số: viết, lưu, sửa và đối chiếu với sự kiện thực tế (theo lá số đã lưu của tài khoản). */
export function ChartPredictionsPanel({ chart, school }: { chart: NatalChart; school: ChartSchool }) {
  const { authenticatedUser } = useApp();
  const [form, setForm] = useState<ChartPredictionInput>(() => blank(chart.forecastYear));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [items, setItems] = useState<ChartPrediction[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!authenticatedUser) { setItems([]); return; }
    try { const saved = await findSavedChart(chart); setItems(saved ? await listChartPredictions(saved.id) : []); }
    catch { setItems([]); }
  }, [authenticatedUser, chart]);
  useEffect(() => { void load(); }, [load]);

  const set = (change: Partial<ChartPredictionInput>) => setForm((f) => ({ ...f, ...change }));
  const reset = () => { setForm(blank(chart.forecastYear)); setEditingId(null); };
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi, vui lòng thử lại.'); }
    finally { setBusy(false); }
  };

  const save = () => run(async () => {
    if (!authenticatedUser) throw new Error('Đăng nhập để lưu luận đoán.');
    if (!form.content.trim()) throw new Error('Nhập nội dung luận đoán.');
    const palaceName = form.palaceIndex === null ? '' : chart.palaces.find((p) => p.index === form.palaceIndex)?.name ?? '';
    const input = {
      ...form, palaceName,
      targetYear: form.scope === 'tong_quat' || form.scope === 'nhat_han' ? null : form.targetYear,
      targetMonth: form.scope === 'nguyet_han' ? form.targetMonth : null,
      targetDate: form.scope === 'nhat_han' ? form.targetDate : null,
    };
    if (editingId) {
      const row = await updateChartPrediction(editingId, input);
      setItems((list) => list.map((r) => (r.id === row.id ? row : r)));
      setMessage('Đã cập nhật luận đoán.');
    } else {
      const saved = await ensureSavedChart(chart, school);
      const row = await createChartPrediction(saved.id, input);
      setItems((list) => [row, ...list]);
      setMessage('Đã lưu luận đoán vào lá số.');
    }
    reset();
  });
  const patch = (id: string, change: { actualEvent?: string; match?: MatchStatus }) => run(async () => {
    const row = await updateChartPrediction(id, change);
    setItems((list) => list.map((r) => (r.id === id ? row : r)));
  });
  const remove = (id: string) => run(async () => {
    if (!window.confirm('Xóa luận đoán này?')) return;
    await deleteChartPrediction(id);
    setItems((list) => list.filter((r) => r.id !== id));
    if (editingId === id) reset();
  });
  const edit = (row: ChartPrediction) => { setEditingId(row.id); setForm(fromRow(row)); setMessage('Đang sửa luận đoán.'); };

  const field = 'w-full rounded border border-white/20 bg-transparent p-1 text-sm';
  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3 text-sm" aria-labelledby="chart-predictions-title">
    <h2 id="chart-predictions-title" className="font-semibold">Luận đoán lá số {chart.name ? `· ${chart.name}` : ''}</h2>
    {!authenticatedUser && <p className="opacity-70">Đăng nhập để lưu luận đoán theo lá số và đối chiếu với sự kiện thực tế.</p>}
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="flex flex-col">Tiêu đề<input className={field} value={form.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} placeholder="VD: Tài lộc năm 2027" /></label>
      <label className="flex flex-col">Chủ đề<input className={field} value={form.topic} maxLength={100} onChange={(e) => set({ topic: e.target.value })} placeholder="Sự nghiệp, tình cảm, sức khỏe…" /></label>
      <label className="flex flex-col">Cung
        <select className={field} value={form.palaceIndex ?? ''} onChange={(e) => set({ palaceIndex: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">Toàn lá số</option>
          {chart.palaces.map((p) => <option key={p.index} value={p.index}>{p.name}</option>)}
        </select></label>
      <label className="flex flex-col">Phạm vi
        <select className={field} value={form.scope} onChange={(e) => set({ scope: e.target.value as PredictionScope })}>
          {Object.entries(PREDICTION_SCOPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      {(form.scope === 'dai_han' || form.scope === 'luu_nien' || form.scope === 'nguyet_han') &&
        <label className="flex flex-col">{form.scope === 'dai_han' ? 'Năm (trong Đại hạn)' : 'Năm'}
          <input type="number" className={field} min={1800} max={2199} value={form.targetYear ?? ''}
            onChange={(e) => set({ targetYear: e.target.value ? Number(e.target.value) : null })} /></label>}
      {form.scope === 'nguyet_han' && <label className="flex flex-col">Tháng âm
        <select className={field} value={form.targetMonth ?? ''} onChange={(e) => set({ targetMonth: e.target.value ? Number(e.target.value) : null })}>
          <option value="">—</option>
          {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>)}
        </select></label>}
      {form.scope === 'nhat_han' && <label className="flex flex-col">Ngày
        <input type="date" className={field} value={form.targetDate ?? ''} onChange={(e) => set({ targetDate: e.target.value || null })} /></label>}
    </div>
    <label className="flex flex-col">Nội dung luận đoán
      <textarea className={field} rows={5} maxLength={20000} value={form.content} onChange={(e) => set({ content: e.target.value })} /></label>
    <label className="flex flex-col">Ghi chú
      <input className={field} maxLength={4000} value={form.note} onChange={(e) => set({ note: e.target.value })} /></label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded bg-amber-500/80 px-3 py-1 font-medium text-slate-950 disabled:opacity-50" disabled={busy || !authenticatedUser} onClick={save}>
        {editingId ? 'Cập nhật luận đoán' : 'Lưu luận đoán'}</button>
      {editingId && <button type="button" className="rounded border border-white/20 px-3 py-1" onClick={() => { reset(); setMessage(''); }}>Hủy sửa</button>}
      {message && <span role="status" className="self-center opacity-80">{message}</span>}
    </div>
    {items.length > 0 && <div className="space-y-2">
      <h3 className="font-semibold">Đã lưu ({items.length})</h3>
      {items.map((p) => <article key={p.id} className={`rounded border p-2 ${editingId === p.id ? 'border-amber-300' : 'border-white/15'}`}>
        <header className="flex flex-wrap items-baseline gap-2">
          <strong>{p.title || p.topic || 'Luận đoán'}</strong>
          <span className="text-xs opacity-70">{[PREDICTION_SCOPE_LABELS[p.scope], periodText(p), p.palaceName && `cung ${p.palaceName}`, p.title && p.topic]
            .filter(Boolean).join(' · ')} · lưu {new Date(p.createdAt).toLocaleDateString('vi-VN')}</span>
          <span className="ml-auto flex gap-2">
            <button type="button" className="text-xs underline" onClick={() => edit(p)}>Sửa</button>
            <button type="button" className="text-xs text-red-300 underline" onClick={() => remove(p.id)}>Xóa</button>
          </span>
        </header>
        <p className="mt-1 whitespace-pre-wrap">{p.content}</p>
        {p.note && <p className="mt-1 text-xs opacity-70">Ghi chú: {p.note}</p>}
        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
          <input key={p.id + p.updatedAt} className={field} defaultValue={p.actualEvent} maxLength={4000} placeholder="Sự kiện thực tế"
            aria-label="Sự kiện thực tế" onBlur={(e) => { if (e.target.value !== p.actualEvent) void patch(p.id, { actualEvent: e.target.value }); }} />
          <select className={field} value={p.match} aria-label="Đối chiếu" onChange={(e) => void patch(p.id, { match: e.target.value as MatchStatus })}>
            {Object.entries(MATCH_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </article>)}
    </div>}
  </section>;
}
