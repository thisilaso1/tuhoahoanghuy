import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  defaultPrediction, deleteLimitEvent, deletePalaceScore, listBalanceTraces, listAllCharts, listCharts, listLimitEvents, listPalaceScores, MATCH_LABELS, type BalanceTrace,
  saveLimitDays, updateLimitEvent, type LimitEvent, type MatchStatus, type PalaceScore, type SavedChart,
} from '../../api/userData';
import { calculateDailyLimits, LAYER_LABELS, type DailyLimitRow, type TransformationLayer } from '../../domain/dailyLimits';
import { solarToLunar } from '../../domain/lunarCalendar';
import { generateNatalChart } from '../../domain/tuViEngine';
import { PALACE_NAMES } from '../../domain/types';

const pad = (value: number) => String(value).padStart(2, '0');
const isoDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;
const today = () => { const now = new Date(); return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate()); };
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MATCH_STYLE: Record<MatchStatus, string> = {
  pending: 'border-white/20', matched: 'border-emerald-400/60', partial: 'border-amber-400/60', missed: 'border-red-400/60',
};

/** Nhật hạn row of a saved chart on a solar date (Khâm Thiên engine), or an error message. */
export function limitRowForDate(chart: SavedChart, iso: string): DailyLimitRow | string {
  const [year, month, day] = iso.split('-').map(Number);
  const lunar = solarToLunar(day, month, year);
  if (lunar.isLeap) return 'Chưa có quy tắc an Nhật hạn cho tháng nhuận.';
  const natal = generateNatalChart({ ...chart.birthInput, forecastYear: lunar.lYear });
  const row = calculateDailyLimits(natal, lunar.lYear, lunar.lMonth).rows[lunar.lDay - 1];
  return row ?? 'Không tìm thấy ngày âm lịch tương ứng.';
}

/** Monthly calendar of saved limit days: filter, add (several days at once), edit, compare with what happened. */
export function LimitCalendarView() {
  const { authenticatedUser, navigateTo } = useApp();
  const [month, setMonth] = useState(today().slice(0, 7));
  const [charts, setCharts] = useState<SavedChart[]>([]);
  const [events, setEvents] = useState<LimitEvent[]>([]);
  const [scores, setScores] = useState<PalaceScore[]>([]);
  const [traces, setTraces] = useState<BalanceTrace[]>([]);
  const [chartId, setChartId] = useState('');
  const [palace, setPalace] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addChartId, setAddChartId] = useState('');
  const [addNote, setAddNote] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Admin: "Tất cả" covers every account's charts.
  const all = authenticatedUser?.role === 'admin';
  const load = useCallback(async () => {
    try {
      const [loadedEvents, loadedScores, loadedTraces] = await Promise.all([listLimitEvents({ month, chartId, palace, all }), listPalaceScores({ month, chartId, all }),
        listBalanceTraces({ month, chartId, all }).catch(() => [] as BalanceTrace[])]);
      setTraces(loadedTraces.filter((trace) => !palace || trace.palaceName === palace));
      setEvents(loadedEvents);
      setScores(loadedScores.filter((score) => !palace || score.palaceName === palace));
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không tải được lịch ứng hạn.'); }
  }, [month, chartId, palace, all]);
  useEffect(() => { if (authenticatedUser) void load(); }, [authenticatedUser, load]);
  useEffect(() => {
    if (!authenticatedUser) return;
    (all ? listAllCharts() : listCharts()).then((items) => { setCharts(items); setAddChartId((current) => current || items[0]?.id || ''); })
      .catch(() => setCharts([]));
  }, [authenticatedUser, all]);

  const [year, monthNumber] = month.split('-').map(Number);
  const cells = useMemo(() => {
    const first = new Date(year, monthNumber - 1, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(year, monthNumber, 0).getDate();
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, index) => index + 1)];
  }, [year, monthNumber]);
  const byDate = useMemo(() => {
    const map = new Map<string, LimitEvent[]>();
    for (const event of events) map.set(event.solarDate, [...(map.get(event.solarDate) ?? []), event]);
    return map;
  }, [events]);
  const scoresByDate = useMemo(() => {
    const map = new Map<string, PalaceScore[]>();
    for (const score of scores) map.set(score.solarDate, [...(map.get(score.solarDate) ?? []), score]);
    return map;
  }, [scores]);

  if (!authenticatedUser) {
    return <main className="mx-auto max-w-5xl p-4"><h1 className="text-xl font-semibold">Lịch ứng hạn</h1>
      <p className="mt-2">Đăng nhập để xem và lưu ngày ứng hạn.</p>
      <button type="button" className="mt-3 rounded-lg bg-amber-200 px-3 py-1.5 text-slate-950" onClick={() => navigateTo('/dang-nhap')}>Đăng nhập</button></main>;
  }

  const shiftMonth = (delta: number) => {
    const date = new Date(year, monthNumber - 1 + delta, 1);
    setMonth(`${date.getFullYear()}-${pad(date.getMonth() + 1)}`);
    setSelected(new Set());
  };
  const toggleDay = (iso: string) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(iso)) next.delete(iso); else next.add(iso);
    return next;
  });
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi, vui lòng thử lại.'); }
    finally { setBusy(false); }
  };

  const addForSelected = () => run(async () => {
    const chart = charts.find((item) => item.id === addChartId);
    if (!chart) throw new Error('Chọn lá số để thêm ngày ứng hạn (lưu lá số ở trang Hồ sơ trước).');
    const rows: DailyLimitRow[] = []; const skipped: string[] = [];
    for (const iso of [...selected].sort()) {
      const row = limitRowForDate(chart, iso);
      if (typeof row === 'string') skipped.push(`${iso.split('-').reverse().join('/')}: ${row}`); else rows.push(row);
    }
    if (rows.length) await saveLimitDays(chart.id, rows, defaultPrediction, addNote.trim());
    setMessage(`Đã thêm ${rows.length} ngày ứng hạn cho “${chart.name}”.` + (skipped.length ? ' Bỏ qua: ' + skipped.join('; ') : ''));
    setSelected(new Set()); setAddNote('');
    await load();
  });

  const selectedEvents = [...selected].sort().flatMap((iso) => byDate.get(iso) ?? []);
  const selectedScores = [...selected].sort().flatMap((iso) => scoresByDate.get(iso) ?? []);
  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';

  return <main className="mx-auto max-w-6xl space-y-4 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-xl font-semibold">Lịch ứng hạn</h1>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => shiftMonth(-1)} className="rounded border border-white/20 px-2" aria-label="Tháng trước">‹</button>
        <input type="month" className={field} value={month} onChange={(event) => { setMonth(event.target.value); setSelected(new Set()); }} aria-label="Chọn tháng" />
        <button type="button" onClick={() => shiftMonth(1)} className="rounded border border-white/20 px-2" aria-label="Tháng sau">›</button>
      </div>
    </div>
    <div className="flex flex-wrap gap-2 text-sm">
      <label>Lá số <select className={field} value={chartId} onChange={(event) => setChartId(event.target.value)}>
        <option value="">Tất cả</option>{charts.map((chart) => <option key={chart.id} value={chart.id}>{chart.name}{chart.owner ? ` · ${chart.owner.name || chart.owner.email}` : ''}</option>)}
      </select></label>
      <label>Cung chức <select className={field} value={palace} onChange={(event) => setPalace(event.target.value)}>
        <option value="">Tất cả</option>{PALACE_NAMES.map((name) => <option key={name} value={name}>{name}</option>)}
      </select></label>
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}

    <div className="grid grid-cols-7 gap-1 text-xs" role="grid" aria-label={`Lịch tháng ${monthNumber}/${year}`}>
      {WEEKDAYS.map((name) => <div key={name} className="p-1 text-center font-semibold">{name}</div>)}
      {cells.map((day, index) => {
        if (!day) return <div key={'pad-' + index} />;
        const iso = isoDate(year, monthNumber, day);
        const lunar = solarToLunar(day, monthNumber, year);
        const dayEvents = byDate.get(iso) ?? [];
        const needsUpdate = iso < today() && dayEvents.some((event) => !event.actualEvent);
        return <button type="button" key={iso} onClick={() => toggleDay(iso)} aria-pressed={selected.has(iso)}
          className={`min-h-[78px] rounded border p-1 text-left ${selected.has(iso) ? 'border-amber-300 bg-amber-500/15' : 'border-white/10'} ${iso === today() ? 'ring-1 ring-amber-200/60' : ''}`}>
          <div className="flex justify-between"><strong>{day}</strong>
            <span className="opacity-60">{lunar.lDay === 1 ? `${lunar.lDay}/${lunar.lMonth}${lunar.isLeap ? 'n' : ''}` : lunar.lDay}</span></div>
          {dayEvents.slice(0, 3).map((event) => <div key={event.id} className={`mt-0.5 truncate rounded border px-1 ${MATCH_STYLE[event.match]}`}>
            {event.palaceName} · L{event.snapshot.counts.Lộc} Q{event.snapshot.counts.Quyền} K{event.snapshot.counts.Khoa} K{event.snapshot.counts.Kỵ}
          </div>)}
          {dayEvents.length > 3 && <div className="opacity-70">+{dayEvents.length - 3}</div>}
          {(scoresByDate.get(iso) ?? []).slice(0, 2).map((score) => <div key={score.id} className="mt-0.5 truncate rounded border border-sky-400/40 px-1">
            ⚖ {score.palaceName} {score.total}đ</div>)}
          {traces.filter((trace) => trace.solarDate === iso).slice(0, 2).map((trace) => <div key={trace.id} title={[trace.equation, trace.eventImage].filter(Boolean).join(' · ')}
            className="mt-0.5 truncate rounded border border-fuchsia-400/40 px-1">
            ⇢ {trace.equation || `${trace.palaceName} ${trace.state === 'balanced' ? 'cân bằng' : trace.hoaType}`}</div>)}
          {needsUpdate && <div className="text-amber-300">Cần cập nhật sự kiện</div>}
        </button>;
      })}
    </div>

    <section className="space-y-3 rounded-xl border border-amber-900/30 p-3" aria-labelledby="calendar-selection">
      <h2 id="calendar-selection" className="font-semibold">
        {selected.size ? `${selected.size} ngày đã chọn` : 'Chọn một hoặc nhiều ngày trên lịch để thêm hoặc xem ngày ứng hạn'}
      </h2>
      {selected.size > 0 && <div className="flex flex-wrap items-end gap-2 text-sm">
        <label>Lá số <select className={field} value={addChartId} onChange={(event) => setAddChartId(event.target.value)}>
          {charts.map((chart) => <option key={chart.id} value={chart.id}>{chart.name}{chart.owner ? ` · ${chart.owner.name || chart.owner.email}` : ''}</option>)}
        </select></label>
        <label className="flex min-w-[200px] flex-1 flex-col">Ghi chú<input className={field} value={addNote} onChange={(event) => setAddNote(event.target.value)} /></label>
        <button type="button" disabled={busy || !charts.length} onClick={addForSelected}
          className="rounded-lg bg-amber-200 px-3 py-1.5 font-semibold text-slate-950 disabled:opacity-40">Thêm ngày ứng hạn cho {selected.size} ngày</button>
        <button type="button" onClick={() => setSelected(new Set())} className="rounded border border-white/20 px-2 py-1">Bỏ chọn</button>
      </div>}
      {selectedEvents.map((event) => <EventEditor key={event.id} event={event} busy={busy} run={run} reload={load} />)}
      {selectedScores.length > 0 && <div className="space-y-2">
        <h3 className="text-sm font-semibold">Điểm Phi Hóa đã tính (đối chiếu với sự kiện thực tế)</h3>
        {selectedScores.map((score) => <article key={score.id} className="rounded-lg border border-sky-400/40 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{score.chartName} · {score.solarDate.split('-').reverse().join('/')} (âm {score.lunarDate.day}/{score.lunarDate.month}/{score.lunarDate.year}) · Cung {score.palaceName} · {score.total} điểm</strong>
            <button type="button" disabled={busy} className="rounded border border-red-400/40 px-2 text-red-300" onClick={() => run(async () => {
              if (!window.confirm('Xóa bản tính điểm này?')) return;
              await deletePalaceScore(score.id); await load();
            })}>Xóa</button>
          </div>
          <div>{score.formula}</div><div>{score.numeric}</div>
          <ul className="mt-1 text-xs opacity-80">{score.components.map((c) => <li key={c.key}>{c.key} = {c.name}: {c.sign < 0 ? '−' : '+'}{c.value}{c.weight !== 1 ? ` × ${c.weight}` : ''}{c.note ? ` (${c.note})` : ''}</li>)}</ul>
          {score.note && <div className="text-xs">Ghi chú: {score.note}</div>}
          {(byDate.get(score.solarDate) ?? []).filter((event) => event.chartId === score.chartId && event.actualEvent).map((event) =>
            <div key={event.id} className="mt-1 text-xs">Sự kiện thực tế: {event.actualEvent} · {MATCH_LABELS[event.match]}</div>)}
        </article>)}
      </div>}
    </section>
  </main>;
}

function EventEditor({ event, busy, run, reload }: { event: LimitEvent; busy: boolean; run: (action: () => Promise<void>) => Promise<void>; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState({ prediction: event.prediction, note: event.note, actualEvent: event.actualEvent, match: event.match });
  const field = 'w-full rounded border border-white/20 bg-transparent p-1 text-sm';
  const counts = event.snapshot.counts;
  return <article className={`rounded-lg border p-3 text-sm ${MATCH_STYLE[event.match]}`}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <strong>{event.chartName} · {event.solarDate.split('-').reverse().join('/')} (âm {event.lunarDate.day}/{event.lunarDate.month}/{event.lunarDate.year}) · Cung {event.palaceName}</strong>
      <span>Lộc {counts.Lộc} · Quyền {counts.Quyền} · Khoa {counts.Khoa} · Kỵ {counts.Kỵ}{event.snapshot.combinations.length ? ' · ' + event.snapshot.combinations.join(', ') : ''}</span>
    </header>
    <details className="mt-1 text-xs"><summary className="cursor-pointer">Tứ Hóa lưu lúc tạo sự kiện</summary>
      <ul>{event.snapshot.transformations.map((item, index) =>
        <li key={index}>{LAYER_LABELS[item.layer as TransformationLayer] ?? item.layer}: Hóa {item.type} · {item.star}</li>)}</ul>
    </details>
    <div className="mt-2 grid gap-2 md:grid-cols-2">
      <label>Nội dung dự đoán<textarea className={field} rows={3} value={draft.prediction} onChange={(e) => setDraft({ ...draft, prediction: e.target.value })} /></label>
      <label>Sự kiện thực tế đã xảy ra<textarea className={field} rows={3} value={draft.actualEvent} placeholder="Cập nhật sau khi ngày ứng hạn đã qua"
        onChange={(e) => setDraft({ ...draft, actualEvent: e.target.value })} /></label>
      <label>Ghi chú cá nhân<input className={field} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></label>
      <label>Đối chiếu dự đoán với thực tế<select className={field} value={draft.match} onChange={(e) => setDraft({ ...draft, match: e.target.value as MatchStatus })}>
        {(Object.keys(MATCH_LABELS) as MatchStatus[]).map((key) => <option key={key} value={key}>{MATCH_LABELS[key]}</option>)}
      </select></label>
    </div>
    <div className="mt-2 flex gap-2">
      <button type="button" disabled={busy} onClick={() => run(async () => { await updateLimitEvent(event.id, draft); await reload(); })}
        className="rounded bg-amber-200 px-3 py-1 font-semibold text-slate-950 disabled:opacity-40">Lưu thay đổi</button>
      <button type="button" disabled={busy} onClick={() => run(async () => {
        if (!window.confirm('Xóa ngày ứng hạn này?')) return;
        await deleteLimitEvent(event.id); await reload();
      })} className="rounded border border-red-400/40 px-3 py-1 text-red-300">Xóa</button>
    </div>
  </article>;
}
