import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  askQuestion, createChartPrediction, deleteChartPrediction, deleteQuestion, ensureSavedChart, findSavedChart, listChartPredictions,
  listQuestions, updateChartPrediction, MATCH_LABELS, PREDICTION_SCOPE_LABELS, QUESTION_STATUS_LABELS,
  type ChartPrediction, type ChartPredictionInput, type ChartQuestion, type ChartSchool, type MatchStatus, type PredictionScope,
} from '../../api/userData';
import { setOpenedSavedChart, useOpenedSavedChart } from '../../state/openedSavedChart';
import { RichHtml, RichTextEditor, richHtmlToText } from '../common/RichText';
import type { NatalChart } from '../../domain/types';

const blank = (year: number): ChartPredictionInput => ({
  title: '', topic: '', scope: 'tong_quat', palaceIndex: null, palaceName: '',
  targetYear: year, targetMonth: null, targetDate: null, content: '', contentHtml: '', note: '',
});
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fromRow = (row: ChartPrediction): ChartPredictionInput => ({
  title: row.title, topic: row.topic, scope: row.scope, palaceIndex: row.palaceIndex, palaceName: row.palaceName,
  targetYear: row.targetYear, targetMonth: row.targetMonth, targetDate: row.targetDate, content: row.content,
  // Older plain-text luận đoán open in the editor as paragraphs.
  contentHtml: row.contentHtml || row.content.split('\n').map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`).join(''),
  note: row.note,
});
const periodText = (p: ChartPrediction) => {
  if (p.scope === 'tong_quat') return '';
  if (p.scope === 'nhat_han') return p.targetDate ? p.targetDate.split('-').reverse().join('/') : '';
  if (p.scope === 'nguyet_han') return [p.targetMonth && `tháng ${p.targetMonth}`, p.targetYear].filter(Boolean).join('/');
  return p.targetYear ? String(p.targetYear) : '';
};
const dateText = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

/** Luận đoán của lá số: admin soạn (editor có định dạng) cho lá số của bất kỳ ai; chủ lá số xem, ghi sự kiện thực tế và gửi câu hỏi cần luận. */
export function ChartPredictionsPanel({ chart, school }: { chart: NatalChart; school: ChartSchool }) {
  const { authenticatedUser } = useApp();
  const admin = authenticatedUser?.role === 'admin';
  const opened = useOpenedSavedChart();
  const openedHere = opened && opened.natalId === chart.id ? opened : null;
  const [savedId, setSavedId] = useState<string | null>(null);
  const [form, setForm] = useState<ChartPredictionInput>(() => blank(chart.forecastYear));
  const [editorKey, setEditorKey] = useState('new-0');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [answering, setAnswering] = useState<ChartQuestion | null>(null);
  const [items, setItems] = useState<ChartPrediction[]>([]);
  const [questions, setQuestions] = useState<ChartQuestion[]>([]);
  const [newQuestion, setNewQuestion] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!authenticatedUser) { setItems([]); setQuestions([]); setSavedId(null); return; }
    try {
      const id = openedHere?.savedId ?? (await findSavedChart(chart))?.id ?? null;
      setSavedId(id);
      if (!id) { setItems([]); setQuestions([]); return; }
      const [predictions, asked] = await Promise.all([listChartPredictions(id), listQuestions({ chartId: id })]);
      setItems(predictions); setQuestions(asked);
    } catch { setItems([]); setQuestions([]); }
  }, [authenticatedUser, chart, openedHere?.savedId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);
  // Opened from the admin queue to answer a question: preselect it.
  useEffect(() => {
    if (!openedHere?.questionId) return;
    const question = questions.find((q) => q.id === openedHere.questionId && q.status === 'open');
    if (question) setAnswering(question);
  }, [openedHere?.questionId, questions]);

  const set = (change: Partial<ChartPredictionInput>) => setForm((f) => ({ ...f, ...change }));
  const reset = () => { setForm(blank(chart.forecastYear)); setEditingId(null); setAnswering(null); setEditorKey('new-' + Date.now()); };
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi, vui lòng thử lại.'); }
    finally { setBusy(false); }
  };
  const chartId = async () => savedId ?? (await ensureSavedChart(chart, school)).id;

  const save = () => run(async () => {
    if (!authenticatedUser) throw new Error('Đăng nhập để lưu luận đoán.');
    const content = richHtmlToText(form.contentHtml);
    if (!content) throw new Error('Nhập nội dung luận đoán.');
    const palaceName = form.palaceIndex === null ? '' : chart.palaces.find((p) => p.index === form.palaceIndex)?.name ?? '';
    const input = {
      ...form, content, palaceName,
      targetYear: form.scope === 'tong_quat' || form.scope === 'nhat_han' ? null : form.targetYear,
      targetMonth: form.scope === 'nguyet_han' ? form.targetMonth : null,
      targetDate: form.scope === 'nhat_han' ? form.targetDate : null,
    };
    if (editingId) {
      const row = await updateChartPrediction(editingId, input);
      setItems((list) => list.map((r) => (r.id === row.id ? row : r)));
      setMessage('Đã cập nhật luận đoán.');
    } else {
      const id = await chartId();
      setSavedId(id);
      const row = await createChartPrediction(id, { ...input, ...(answering ? { questionId: answering.id } : {}) });
      setItems((list) => [row, ...list]);
      if (answering) {
        setQuestions((list) => list.map((q) => (q.id === answering.id ? { ...q, status: 'answered', predictionId: row.id } : q)));
        if (openedHere?.questionId === answering.id) setOpenedSavedChart({ ...openedHere, questionId: undefined, question: undefined });
      }
      setMessage(answering ? 'Đã lưu luận đoán và đánh dấu câu hỏi là đã luận.' : 'Đã lưu luận đoán vào lá số.');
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
  const edit = (row: ChartPrediction) => {
    setEditingId(row.id); setAnswering(null); setForm(fromRow(row)); setEditorKey('edit-' + row.id + '-' + row.updatedAt);
    setMessage('Đang sửa luận đoán.');
  };
  const ask = () => run(async () => {
    if (!authenticatedUser) throw new Error('Đăng nhập để gửi câu hỏi.');
    if (!newQuestion.trim()) throw new Error('Nhập câu hỏi.');
    const id = await chartId();
    setSavedId(id);
    const row = await askQuestion(id, newQuestion.trim());
    setQuestions((list) => [...list, row]);
    setNewQuestion('');
    setMessage('Đã gửi câu hỏi. Luận đoán sẽ hiện ở đây khi được trả lời.');
  });
  const removeQuestion = (q: ChartQuestion) => run(async () => {
    if (!window.confirm('Xóa câu hỏi này?')) return;
    await deleteQuestion(q.id);
    setQuestions((list) => list.filter((x) => x.id !== q.id));
    if (answering?.id === q.id) setAnswering(null);
  });

  const field = 'w-full rounded border border-white/20 bg-transparent p-1 text-sm';
  const canWrite = Boolean(authenticatedUser);
  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3 text-sm" aria-labelledby="chart-predictions-title">
    <h2 id="chart-predictions-title" className="font-semibold">Luận đoán lá số {chart.name ? `· ${chart.name}` : ''}
      {admin && <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs text-amber-200">Admin</span>}</h2>
    {openedHere?.ownerEmail && <p className="text-xs opacity-80">Lá số của tài khoản <strong>{openedHere.ownerName || openedHere.ownerEmail}</strong> ({openedHere.ownerEmail})</p>}
    {!authenticatedUser && <p className="opacity-70">Đăng nhập để xem luận đoán, gửi câu hỏi cần luận và đối chiếu với sự kiện thực tế.</p>}

    {authenticatedUser && <div className="space-y-2 rounded border border-white/10 p-2">
      <h3 className="font-semibold">Câu hỏi cần luận</h3>
      {questions.length === 0 && <p className="text-xs opacity-70">Chưa có câu hỏi cho lá số này.</p>}
      <ul className="space-y-1">
        {questions.map((q) => <li key={q.id} className={`flex flex-wrap items-baseline gap-2 rounded p-1 ${answering?.id === q.id ? 'bg-amber-500/10' : ''}`}>
          <span className="flex-1 whitespace-pre-wrap">{q.question}</span>
          <span className="text-xs opacity-70">{QUESTION_STATUS_LABELS[q.status]} · {dateText(q.createdAt)}</span>
          {admin && q.status === 'open' && <button type="button" className="text-xs underline" onClick={() => { reset(); setAnswering(q); set({ title: q.question.slice(0, 200) }); setMessage('Đang luận cho câu hỏi đã chọn.'); }}>Luận câu này</button>}
          {(admin || q.status === 'open') && <button type="button" className="text-xs text-red-300 underline" onClick={() => removeQuestion(q)}>Xóa</button>}
        </li>)}
      </ul>
      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea className={field} rows={2} maxLength={4000} value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)}
          placeholder="Bạn muốn hỏi gì về lá số này? (công việc, tình duyên, sức khỏe, năm nào…)" aria-label="Câu hỏi cần luận" />
        <button type="button" className="rounded border border-amber-300/60 px-3 py-1 disabled:opacity-50" disabled={busy || !newQuestion.trim()} onClick={ask}>Gửi câu hỏi</button>
      </div>
    </div>}

    {canWrite && <div className="space-y-2">
      <h3 className="font-semibold">{editingId ? 'Sửa luận đoán' : answering ? 'Luận cho câu hỏi' : 'Viết luận đoán'}</h3>
      {answering && <p className="rounded bg-amber-500/10 p-2">Câu hỏi: <em>{answering.question}</em>
        <button type="button" className="ml-2 text-xs underline" onClick={() => setAnswering(null)}>Bỏ chọn</button></p>}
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
      <div>
        <span className="mb-1 block">Nội dung luận đoán</span>
        <RichTextEditor initialHtml={form.contentHtml} resetKey={editorKey} onChange={(html) => set({ contentHtml: html })}
          label="Nội dung luận đoán" placeholder="Soạn hoặc dán bài luận (giữ tiêu đề, in đậm, danh sách từ Word / Google Docs)…" />
      </div>
      <label className="flex flex-col">Ghi chú
        <input className={field} maxLength={4000} value={form.note} onChange={(e) => set({ note: e.target.value })} /></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded bg-amber-500/80 px-3 py-1 font-medium text-slate-950 disabled:opacity-50" disabled={busy} onClick={save}>
          {editingId ? 'Cập nhật luận đoán' : 'Lưu luận đoán'}</button>
        {(editingId || answering) && <button type="button" className="rounded border border-white/20 px-3 py-1" onClick={() => { reset(); setMessage(''); }}>Hủy</button>}
      </div>
    </div>}
    {message && <p role="status" className="opacity-80">{message}</p>}

    {items.length > 0 && <div className="space-y-2">
      <h3 className="font-semibold">Luận đoán đã lưu ({items.length})</h3>
      {items.map((p) => <article key={p.id} className={`rounded border p-3 ${editingId === p.id ? 'border-amber-300' : 'border-white/15'}`}>
        <header className="flex flex-wrap items-baseline gap-2">
          <strong className="text-base">{p.title || p.topic || 'Luận đoán'}</strong>
          <span className="text-xs opacity-70">{[PREDICTION_SCOPE_LABELS[p.scope], periodText(p), p.palaceName && `cung ${p.palaceName}`, p.title && p.topic]
            .filter(Boolean).join(' · ')} · {p.authorRole === 'admin' ? 'Thầy luận' : p.authorName || 'Bạn'} · {dateText(p.createdAt)}</span>
          {p.canEdit && <span className="ml-auto flex gap-2">
            <button type="button" className="text-xs underline" onClick={() => edit(p)}>Sửa</button>
            <button type="button" className="text-xs text-red-300 underline" onClick={() => remove(p.id)}>Xóa</button>
          </span>}
        </header>
        {p.questionId && <p className="mt-1 text-xs opacity-80">Trả lời câu hỏi: <em>{questions.find((q) => q.id === p.questionId)?.question ?? '…'}</em></p>}
        {p.contentHtml ? <RichHtml html={p.contentHtml} className="mt-2" /> : <p className="mt-2 whitespace-pre-wrap">{p.content}</p>}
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
