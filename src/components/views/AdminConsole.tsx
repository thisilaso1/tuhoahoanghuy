import { lunarToday } from '../../domain/lunarToday';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  getSavedChart, listAllCharts, listQuestions, reorderQuestions, updateQuestion, QUESTION_STATUS_LABELS,
  type ChartQuestion, type QuestionStatus, type SavedChart,
} from '../../api/userData';
import { setOpenedSavedChart } from '../../state/openedSavedChart';

const SCHOOL_LABELS = { kham_thien: 'Khâm Thiên', nam_phai: 'Nam Phái' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

/** Quản trị (admin): hàng đợi câu hỏi cần luận — sắp xếp thứ tự, tìm kiếm, mở lá số để luận — và mọi lá số của mọi tài khoản. */
export function AdminConsole() {
  const { createChart, navigateTo } = useApp();
  const [tab, setTab] = useState<'queue' | 'charts'>('queue');
  const [status, setStatus] = useState<QuestionStatus | ''>('open');
  const [query, setQuery] = useState('');
  const [questions, setQuestions] = useState<ChartQuestion[]>([]);
  const [charts, setCharts] = useState<SavedChart[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi, vui lòng thử lại.'); }
    finally { setBusy(false); }
  };
  const load = useCallback(() => run(async () => {
    if (tab === 'queue') setQuestions(await listQuestions({ status: status || undefined, q: query.trim() || undefined }));
    else setCharts(await listAllCharts(query.trim()));
  }), [tab, status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);

  // Reordering needs the whole open queue on screen (no search filter), so ranks stay consistent.
  const canReorder = tab === 'queue' && status === 'open' && !query.trim();
  const move = (index: number, delta: number) => run(async () => {
    const next = [...questions];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setQuestions(next);
    await reorderQuestions(next.map((q) => q.id));
  });
  const toTop = (index: number) => run(async () => {
    const next = [questions[index], ...questions.filter((_, i) => i !== index)];
    setQuestions(next);
    await reorderQuestions(next.map((q) => q.id));
  });
  const setQuestionStatus = (q: ChartQuestion, value: QuestionStatus) => run(async () => {
    await updateQuestion(q.id, { status: value });
    await load();
  });
  const openChart = (chart: SavedChart, question?: ChartQuestion) => run(async () => {
    const natal = await createChart({ ...chart.birthInput, forecastYear: lunarToday().lYear }, chart.school);
    setOpenedSavedChart({ savedId: chart.id, natalId: natal.id, ownerName: chart.owner?.name, ownerEmail: chart.owner?.email,
      questionId: question?.id, question: question?.question });
    navigateTo('/menh-ban');
  });
  const openQuestion = (q: ChartQuestion) => run(async () => {
    const chart = await getSavedChart(q.chartId);
    await openChart({ ...chart, owner: chart.owner ?? q.owner }, q);
  });

  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';
  return <section className="rounded-xl border border-amber-500/40 p-4" aria-labelledby="admin-console-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="admin-console-title" className="font-semibold">Quản trị luận đoán <span className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs text-amber-200">Admin</span></h2>
      <div className="flex gap-1" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'queue'} onClick={() => setTab('queue')}
          className={`rounded px-3 py-1 text-sm ${tab === 'queue' ? 'bg-amber-200 text-slate-950' : 'border border-white/20'}`}>Hàng đợi câu hỏi</button>
        <button type="button" role="tab" aria-selected={tab === 'charts'} onClick={() => setTab('charts')}
          className={`rounded px-3 py-1 text-sm ${tab === 'charts' ? 'bg-amber-200 text-slate-950' : 'border border-white/20'}`}>Tất cả lá số</button>
      </div>
    </div>
    <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void load(); }}>
      <input className={field + ' min-w-48 flex-1'} value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={tab === 'queue' ? 'Tìm theo câu hỏi, tên lá số, tên hoặc email người hỏi…' : 'Tìm theo tên lá số, tên hoặc email chủ tài khoản…'} aria-label="Tìm kiếm" />
      {tab === 'queue' && <select className={field} value={status} onChange={(e) => setStatus(e.target.value as QuestionStatus | '')} aria-label="Trạng thái">
        <option value="open">Đang chờ luận</option><option value="answered">Đã luận</option><option value="closed">Đã đóng</option><option value="">Tất cả</option>
      </select>}
      <button type="submit" className="rounded border border-amber-900/40 px-3 py-1 text-sm" disabled={busy}>Tìm</button>
    </form>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}

    {tab === 'queue' && <>
      <p className="mt-2 text-xs opacity-70">{canReorder ? 'Thứ tự từ trên xuống là thứ tự luận. Dùng ↑ ↓ hoặc “Lên đầu” để xếp hạng.' : 'Bỏ ô tìm kiếm và chọn “Đang chờ luận” để sắp xếp thứ tự.'}</p>
      <ol className="mt-2 space-y-2">
        {questions.map((q, i) => <li key={q.id} className="rounded-lg border border-white/10 p-2 text-sm">
          <div className="flex flex-wrap items-start gap-2">
            <span className="mt-0.5 inline-grid h-6 min-w-6 place-items-center rounded-full bg-amber-500/20 px-1 text-xs font-bold">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap font-medium">{q.question}</p>
              <p className="text-xs opacity-70">{q.owner?.name || '—'} ({q.owner?.email || q.owner?.id}) · lá số <strong>{q.chartName}</strong> · {when(q.createdAt)} · {QUESTION_STATUS_LABELS[q.status]}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              {canReorder && <>
                <button type="button" className="rounded border border-white/20 px-2" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Lên một bậc">↑</button>
                <button type="button" className="rounded border border-white/20 px-2" disabled={busy || i === questions.length - 1} onClick={() => move(i, 1)} aria-label="Xuống một bậc">↓</button>
                <button type="button" className="rounded border border-white/20 px-2 text-xs" disabled={busy || i === 0} onClick={() => toTop(i)}>Lên đầu</button>
              </>}
              <button type="button" className="rounded bg-amber-200 px-2 py-0.5 text-xs font-semibold text-slate-950" disabled={busy} onClick={() => openQuestion(q)}>Mở lá số để luận</button>
              {q.status === 'open' && <button type="button" className="rounded border border-white/20 px-2 text-xs" disabled={busy} onClick={() => setQuestionStatus(q, 'closed')}>Đóng</button>}
              {q.status !== 'open' && <button type="button" className="rounded border border-white/20 px-2 text-xs" disabled={busy} onClick={() => setQuestionStatus(q, 'open')}>Mở lại</button>}
            </div>
          </div>
        </li>)}
        {!questions.length && <li className="text-sm opacity-70">Không có câu hỏi nào.</li>}
      </ol>
    </>}

    {tab === 'charts' && <ul className="mt-3 space-y-2">
      {charts.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-2 text-sm">
        <span><strong>{c.name}</strong> · {c.birthInput.gender} · {c.birthInput.date.split('-').reverse().join('/')}{c.birthInput.calendar === 'lunar' ? ' âm lịch' : ''} · {c.birthInput.time}
          {' · '}{SCHOOL_LABELS[c.school]}<br /><span className="text-xs opacity-70">Tài khoản: {c.owner?.name || '—'} ({c.owner?.email || c.owner?.id}) · cập nhật {when(c.updatedAt)}</span></span>
        <button type="button" className="rounded border border-amber-900/40 px-2 py-0.5" disabled={busy} onClick={() => openChart(c)}>Mở & luận</button>
      </li>)}
      {!charts.length && <li className="text-sm opacity-70">Không có lá số nào.</li>}
    </ul>}
  </section>;
}
