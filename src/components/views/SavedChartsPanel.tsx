import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  deleteSavedChart, ensureSavedChart, listCharts, updateSavedChart, type ChartSchool, type SavedChart,
} from '../../api/userData';
import type { Gender } from '../../domain/types';

const SCHOOL_LABELS: Record<ChartSchool, string> = { kham_thien: 'Khâm Thiên', nam_phai: 'Nam Phái' };

/** Charts saved in the account: search by name, open without re-entering data, edit and delete. */
export function SavedChartsPanel() {
  const { activeChart, createChart, navigateTo, settings } = useApp();
  const [items, setItems] = useState<SavedChart[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<SavedChart | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (q: string) => {
    try { setItems(await listCharts(q)); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không tải được danh sách lá số.'); }
  }, []);
  useEffect(() => { void load(''); }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi, vui lòng thử lại.'); }
    finally { setBusy(false); }
  };

  const saveCurrent = () => run(async () => {
    const saved = await ensureSavedChart(activeChart, settings.school as ChartSchool);
    setMessage(`Đã lưu lá số “${saved.name}” vào tài khoản.`);
    await load(query);
  });
  const open = (item: SavedChart) => run(async () => {
    await createChart({ ...item.birthInput, forecastYear: new Date().getFullYear() }, item.school);
    navigateTo('/menh-ban');
  });
  const remove = (item: SavedChart) => run(async () => {
    if (!window.confirm(`Xóa lá số “${item.name}” khỏi tài khoản? Các ngày ứng hạn đã lưu của lá số này cũng bị xóa.`)) return;
    const result = await deleteSavedChart(item.id);
    setMessage(`Đã xóa lá số “${item.name}”` + (result.events ? ` và ${result.events} ngày ứng hạn.` : '.'));
    await load(query);
  });
  const saveEdit = () => editing && run(async () => {
    await updateSavedChart(editing.id, { name: editing.name, school: editing.school, birthInput: editing.birthInput });
    setEditing(null);
    setMessage('Đã cập nhật lá số.');
    await load(query);
  });
  const field = 'rounded border border-white/20 bg-transparent p-1 text-sm';

  return <section className="rounded-xl border border-amber-900/30 p-4" aria-labelledby="saved-charts-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="saved-charts-title" className="font-semibold">Lá số đã lưu trong tài khoản</h2>
      <button type="button" disabled={busy} onClick={saveCurrent} className="rounded-lg bg-amber-200 px-3 py-1.5 text-sm font-semibold text-slate-950 disabled:opacity-40">
        Lưu lá số đang xem ({activeChart.name})
      </button>
    </div>
    <form className="mt-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); void load(query); }}>
      <input className={field + ' flex-1'} placeholder="Tìm theo tên…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Tìm lá số theo tên" />
      <button type="submit" className="rounded-lg border border-amber-900/40 px-3 py-1 text-sm">Tìm</button>
    </form>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    <ul className="mt-3 space-y-2">
      {items.map((item) => <li key={item.id} className="rounded-lg border border-white/10 p-2 text-sm">
        {editing?.id === item.id ? <div className="grid gap-2 sm:grid-cols-5">
          <input className={field} aria-label="Họ tên" value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
          <input className={field} aria-label="Ngày sinh" type="date" value={editing.birthInput.date}
            onChange={(event) => setEditing({ ...editing, birthInput: { ...editing.birthInput, date: event.target.value } })} />
          <input className={field} aria-label="Giờ sinh" type="time" value={editing.birthInput.time}
            onChange={(event) => setEditing({ ...editing, birthInput: { ...editing.birthInput, time: event.target.value } })} />
          <select className={field} aria-label="Giới tính" value={editing.birthInput.gender}
            onChange={(event) => setEditing({ ...editing, birthInput: { ...editing.birthInput, gender: event.target.value as Gender } })}>
            <option value="Nam">Nam</option><option value="Nữ">Nữ</option>
          </select>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={saveEdit} className="rounded bg-amber-200 px-2 text-slate-950">Lưu</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded border border-white/20 px-2">Hủy</button>
          </div>
        </div> : <div className="flex flex-wrap items-center justify-between gap-2">
          <span><strong>{item.name}</strong> · {item.birthInput.gender} · {item.birthInput.date.split('-').reverse().join('/')} {item.birthInput.time}
            {' · '}{item.birthInput.calendar === 'lunar' ? 'Âm lịch' : 'Dương lịch'} · {SCHOOL_LABELS[item.school]}</span>
          <span className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => open(item)} className="rounded border border-amber-900/40 px-2 py-0.5">Mở</button>
            <button type="button" onClick={() => setEditing({ ...item, birthInput: { ...item.birthInput } })} className="rounded border border-white/20 px-2 py-0.5">Sửa</button>
            <button type="button" disabled={busy} onClick={() => remove(item)} className="rounded border border-red-400/40 px-2 py-0.5 text-red-300">Xóa</button>
          </span>
        </div>}
      </li>)}
      {!items.length && <li className="text-sm opacity-70">Chưa có lá số nào{query ? ' khớp với tên đã tìm' : ''}.</li>}
    </ul>
    <p className="mt-2 text-xs opacity-70">Chỉ lưu thông tin đầu vào (họ tên, giới tính, ngày giờ sinh); lá số được an lại bằng engine khi mở. Dữ liệu tách riêng theo tài khoản.</p>
  </section>;
}
