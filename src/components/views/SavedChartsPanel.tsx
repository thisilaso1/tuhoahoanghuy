import { lunarToday } from '../../domain/lunarToday';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  chartBirthInput, deleteSavedChart, ensureSavedChart, listAllCharts, listCharts, saveBirthInput, updateSavedChart,
  type ChartSchool, type SavedChart,
} from '../../api/userData';
import { setOpenedSavedChart } from '../../state/openedSavedChart';
import type { BirthInput, CalendarType, Gender } from '../../domain/types';

const SCHOOL_LABELS: Record<ChartSchool, string> = { kham_thien: 'Khâm Thiên', nam_phai: 'Nam Phái' };
const pad = (value: number) => String(value).padStart(2, '0');

interface ChartDraft {
  name: string;
  gender: Gender;
  calendar: CalendarType;
  day: string;
  month: string;
  year: string;
  time: string;
  isLeapMonth: boolean;
  school: ChartSchool;
}

const emptyDraft = (school: ChartSchool): ChartDraft => ({
  name: '', gender: 'Nam', calendar: 'solar', day: '', month: '', year: '', time: '12:00', isLeapMonth: false, school,
});

function draftFrom(item: SavedChart): ChartDraft {
  const [year, month, day] = item.birthInput.date.split('-');
  return { name: item.name, gender: item.birthInput.gender, calendar: item.birthInput.calendar ?? 'solar',
    day: String(Number(day)), month: String(Number(month)), year, time: item.birthInput.time,
    isLeapMonth: Boolean(item.birthInput.isLeapMonth), school: item.school };
}

/** Birth inputs from the form (solar or lunar date given as day / month / year, so lunar day 30 is allowed). */
export function draftToBirthInput(draft: ChartDraft): BirthInput {
  const name = draft.name.trim();
  const [day, month, year] = [Number(draft.day), Number(draft.month), Number(draft.year)];
  if (!name) throw new Error('Nhập họ tên.');
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year) || day < 1 || day > (draft.calendar === 'lunar' ? 30 : 31)
      || month < 1 || month > 12 || year < 1800 || year > 2199) {
    throw new Error('Ngày sinh không hợp lệ (ngày / tháng / năm 1800–2199).');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time)) throw new Error('Giờ sinh phải dạng HH:mm.');
  return { name, gender: draft.gender, calendar: draft.calendar, date: `${year}-${pad(month)}-${pad(day)}`, time: draft.time,
    isLeapMonth: draft.calendar === 'lunar' && draft.isLeapMonth, forecastYear: lunarToday().lYear };
}

function ChartFields({ draft, onChange }: { draft: ChartDraft; onChange: (draft: ChartDraft) => void }) {
  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';
  const set = <K extends keyof ChartDraft>(key: K, value: ChartDraft[K]) => onChange({ ...draft, [key]: value });
  return <div className="flex flex-wrap items-end gap-2 text-sm">
    <label className="flex flex-col">Họ tên<input className={field} value={draft.name} maxLength={120} onChange={(e) => set('name', e.target.value)} /></label>
    <label className="flex flex-col">Giới tính<select className={field} value={draft.gender} onChange={(e) => set('gender', e.target.value as Gender)}>
      <option value="Nam">Nam</option><option value="Nữ">Nữ</option></select></label>
    <label className="flex flex-col">Lịch<select className={field} value={draft.calendar} onChange={(e) => set('calendar', e.target.value as CalendarType)}>
      <option value="solar">Dương lịch</option><option value="lunar">Âm lịch</option></select></label>
    <label className="flex flex-col">Ngày<input className={field + ' w-14'} inputMode="numeric" value={draft.day} onChange={(e) => set('day', e.target.value)} /></label>
    <label className="flex flex-col">Tháng<input className={field + ' w-14'} inputMode="numeric" value={draft.month} onChange={(e) => set('month', e.target.value)} /></label>
    <label className="flex flex-col">Năm<input className={field + ' w-20'} inputMode="numeric" value={draft.year} onChange={(e) => set('year', e.target.value)} /></label>
    {draft.calendar === 'lunar' && <label className="flex items-center gap-1 pb-1">
      <input type="checkbox" checked={draft.isLeapMonth} onChange={(e) => set('isLeapMonth', e.target.checked)} />Tháng nhuận</label>}
    <label className="flex flex-col">Giờ sinh<input className={field} type="time" value={draft.time} onChange={(e) => set('time', e.target.value)} /></label>
    <label className="flex flex-col">Hệ phái<select className={field} value={draft.school} onChange={(e) => set('school', e.target.value as ChartSchool)}>
      <option value="kham_thien">Khâm Thiên</option><option value="nam_phai">Nam Phái</option></select></label>
  </div>;
}

/** Charts saved in the account (anyone's): add, search by name, open without re-entering data, edit and delete. */
export function SavedChartsPanel() {
  const { activeChart, createChart, navigateTo, settings, savedCharts, authenticatedUser } = useApp();
  const school = settings.school as ChartSchool;
  const isAdmin = authenticatedUser?.role === 'admin';
  // Admin: every account's charts (default), or only their own.
  const [allAccounts, setAllAccounts] = useState(true);
  const showAll = isAdmin && allAccounts;
  const [items, setItems] = useState<SavedChart[]>([]);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<ChartDraft | null>(null);
  const [editing, setEditing] = useState<{ id: string; draft: ChartDraft } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (q: string) => {
    try { setItems(await (showAll ? listAllCharts(q) : listCharts(q))); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không tải được danh sách lá số.'); }
  }, [showAll]);
  useEffect(() => { void load(''); }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi, vui lòng thử lại.'); }
    finally { setBusy(false); }
  };

  const saveCurrent = () => run(async () => {
    const saved = await ensureSavedChart(activeChart, school);
    setMessage(`Đã lưu lá số “${saved.name}” vào tài khoản.`);
    await load(query);
  });
  const saveNew = () => adding && run(async () => {
    const input = draftToBirthInput(adding);
    const saved = await saveBirthInput(input.name, input, adding.school);
    setAdding(null);
    setMessage(`Đã lưu lá số “${saved.name}” vào tài khoản.`);
    await load(query);
  });
  const uploadLocal = () => run(async () => {
    let count = 0;
    for (const chart of savedCharts) { await saveBirthInput(chart.name, chartBirthInput(chart), school); count++; }
    setMessage(`Đã đưa ${count} lá số đang lưu trên máy này lên tài khoản (lá số trùng không bị lưu lặp).`);
    await load(query);
  });
  const open = (item: SavedChart) => run(async () => {
    const natal = await createChart({ ...item.birthInput, forecastYear: lunarToday().lYear }, item.school);
    setOpenedSavedChart({ savedId: item.id, natalId: natal.id, ownerName: item.owner?.name, ownerEmail: item.owner?.email });
    navigateTo('/menh-ban');
  });
  const remove = (item: SavedChart) => run(async () => {
    if (!window.confirm(`Xóa lá số “${item.name}” khỏi tài khoản? Các ngày ứng hạn đã lưu của lá số này cũng bị xóa.`)) return;
    const result = await deleteSavedChart(item.id);
    setMessage(`Đã xóa lá số “${item.name}”` + (result.events ? ` và ${result.events} ngày ứng hạn.` : '.'));
    await load(query);
  });
  const saveEdit = () => editing && run(async () => {
    const input = draftToBirthInput(editing.draft);
    await updateSavedChart(editing.id, { name: input.name, school: editing.draft.school, birthInput: input });
    setEditing(null);
    setMessage('Đã cập nhật lá số.');
    await load(query);
  });
  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';

  return <section className="rounded-xl border border-amber-900/30 p-4" aria-labelledby="saved-charts-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="saved-charts-title" className="font-semibold">{showAll ? `Tất cả lá số của mọi tài khoản (${items.length})` : 'Lá số đã lưu trong tài khoản'}
        {isAdmin && <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs text-amber-200">Admin</span>}</h2>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => setAdding(adding ? null : emptyDraft(school))}
          className="rounded-lg bg-amber-200 px-3 py-1.5 text-sm font-semibold text-slate-950 disabled:opacity-40">+ Thêm lá số mới</button>
        <button type="button" disabled={busy} onClick={saveCurrent} className="rounded-lg border border-amber-900/40 px-3 py-1.5 text-sm">
          Lưu lá số đang xem ({activeChart.name})</button>
        {savedCharts.length > 0 && <button type="button" disabled={busy} onClick={uploadLocal} className="rounded-lg border border-amber-900/40 px-3 py-1.5 text-sm">
          Đưa {savedCharts.length} lá số trên máy lên tài khoản</button>}
      </div>
    </div>
    {adding && <div className="mt-3 space-y-2 rounded-lg border border-amber-900/30 p-3">
      <p className="text-sm">Nhập thông tin lá số của bất kỳ ai (dương lịch hoặc âm lịch):</p>
      <ChartFields draft={adding} onChange={setAdding} />
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={saveNew} className="rounded bg-amber-200 px-3 py-1 text-sm font-semibold text-slate-950">Lưu lá số</button>
        <button type="button" onClick={() => setAdding(null)} className="rounded border border-white/20 px-3 py-1 text-sm">Hủy</button>
      </div>
    </div>}
    <form className="mt-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); void load(query); }}>
      {isAdmin && <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={allAccounts} onChange={(e) => setAllAccounts(e.target.checked)} />Mọi tài khoản</label>}
      <input className={field + ' flex-1'} placeholder={showAll ? 'Tìm theo tên lá số, tên hoặc email chủ tài khoản…' : 'Tìm theo tên…'} value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Tìm lá số theo tên" />
      <button type="submit" className="rounded-lg border border-amber-900/40 px-3 py-1 text-sm">Tìm</button>
    </form>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    <ul className="mt-3 space-y-2">
      {items.map((item) => <li key={item.id} className="rounded-lg border border-white/10 p-2 text-sm">
        {editing?.id === item.id ? <div className="space-y-2">
          <ChartFields draft={editing.draft} onChange={(draft) => setEditing({ id: item.id, draft })} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={saveEdit} className="rounded bg-amber-200 px-3 py-1 text-slate-950">Lưu</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded border border-white/20 px-3 py-1">Hủy</button>
          </div>
        </div> : <div className="flex flex-wrap items-center justify-between gap-2">
          <span><strong>{item.name}</strong> · {item.birthInput.gender} · {item.birthInput.date.split('-').reverse().join('/')}
            {item.birthInput.calendar === 'lunar' ? ` âm lịch${item.birthInput.isLeapMonth ? ' (tháng nhuận)' : ''}` : ''} · {item.birthInput.time}
            {' · '}{SCHOOL_LABELS[item.school]}
            {item.owner && <><br /><span className="text-xs opacity-70">Tài khoản: {item.owner.name || '—'} ({item.owner.email || item.owner.id})</span></>}</span>
          <span className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => open(item)} className="rounded border border-amber-900/40 px-2 py-0.5">Mở</button>
            <button type="button" onClick={() => setEditing({ id: item.id, draft: draftFrom(item) })} className="rounded border border-white/20 px-2 py-0.5">Sửa</button>
            <button type="button" disabled={busy} onClick={() => remove(item)} className="rounded border border-red-400/40 px-2 py-0.5 text-red-300">Xóa</button>
          </span>
        </div>}
      </li>)}
      {!items.length && <li className="text-sm opacity-70">Chưa có lá số nào{query ? ' khớp với tên đã tìm' : ''}.</li>}
    </ul>
    <p className="mt-2 text-xs opacity-70">Chỉ lưu thông tin đầu vào (họ tên, giới tính, ngày giờ sinh); lá số được an lại bằng engine khi mở.
      {isAdmin ? ' Tài khoản admin xem, mở, sửa, xóa được lá số và toàn bộ dữ liệu (ngày ứng hạn, tính điểm, bình hoành, luận đoán, câu hỏi) của mọi tài khoản.' : ' Dữ liệu tách riêng theo tài khoản.'}</p>
  </section>;
}
