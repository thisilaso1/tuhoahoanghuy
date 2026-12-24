import { useMemo, useState } from 'react';
import { calculateDailyLimits, LAYER_LABELS, type DailyLimitRow } from '../../domain/dailyLimits';
import type { MonthlyLimitMethod } from '../../domain/annualLimits';
import type { NatalChart } from '../../domain/types';
import { useApp } from '../../context/AppContext';
import { defaultPrediction, ensureSavedChart, saveLimitDays } from '../../api/userData';

interface Props {
  chart: NatalChart;
  lunarYear: number;
  lunarMonth: number;
  method: MonthlyLimitMethod;
  isLeap: boolean;
}

/** Nhật hạn Khâm Thiên for the selected lunar month, with saving chosen days to the limit calendar. */
export function DailyLimitTable({ chart, lunarYear, lunarMonth, method, isLeap }: Props) {
  const { authenticatedUser, navigateTo } = useApp();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const result = useMemo(() => {
    if (isLeap) return { error: 'Chưa có quy tắc an Nhật hạn cho tháng nhuận.' } as const;
    try { return calculateDailyLimits(chart, lunarYear, lunarMonth, method); }
    catch (error) { return { error: error instanceof Error ? error.message : 'Không tính được Nhật hạn.' } as const; }
  }, [chart, lunarYear, lunarMonth, method, isLeap]);

  const rows: DailyLimitRow[] = 'rows' in result ? result.rows : [];
  const toggle = (day: number) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(day)) next.delete(day); else next.add(day);
    return next;
  });
  const formatSolar = (iso: string) => iso.split('-').reverse().join('/');

  const save = async () => {
    const chosen = rows.filter((row) => selected.has(row.lunarDay));
    if (!chosen.length) { setMessage('Chọn ít nhất một ngày để lưu.'); return; }
    setBusy(true); setMessage('');
    try {
      const saved = await ensureSavedChart(chart, 'kham_thien');
      const events = await saveLimitDays(saved.id, chosen, defaultPrediction, note.trim());
      setMessage(`Đã lưu ${events.length} ngày ứng hạn vào lịch của lá số “${saved.name}”.`);
      setSelected(new Set()); setNote('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không lưu được ngày ứng hạn.');
    } finally { setBusy(false); }
  };

  return <section className="chart-workspace-toolbar mb-4 space-y-3 rounded-xl p-3" aria-labelledby="daily-limit-title">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="daily-limit-title" className="font-semibold">Nhật hạn tháng {lunarMonth}{isLeap ? ' nhuận' : ''} năm {lunarYear} · Khâm Thiên Tứ Hóa</h2>
      {'rows' in result && <p className="text-xs opacity-80">
        Tứ Hóa tổng hợp = nguyên cục + Đại hạn + Lưu niên + Nguyệt hạn · Mùng 1 tại cung khởi Nguyệt hạn, mỗi ngày tiến một cung thuận
      </p>}
    </div>
    {'error' in result ? <p className="text-sm">{result.error}</p> : <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left">
            <th className="p-1"><span className="sr-only">Chọn</span>
              <input type="checkbox" aria-label="Chọn tất cả ngày" checked={selected.size === rows.length && rows.length > 0}
                onChange={(event) => setSelected(event.target.checked ? new Set(rows.map((row) => row.lunarDay)) : new Set())} /></th>
            <th className="p-1">Ngày âm</th><th className="p-1">Ngày dương</th><th className="p-1">Cung Nhật hạn</th>
            <th className="p-1 text-center">Lộc</th><th className="p-1 text-center">Quyền</th><th className="p-1 text-center">Khoa</th><th className="p-1 text-center">Kỵ</th>
            <th className="p-1">Hội tụ</th>
          </tr></thead>
          <tbody>{rows.map((row) => <tr key={row.lunarDay} className={selected.has(row.lunarDay) ? 'bg-amber-500/10' : ''}>
            <td className="p-1"><input type="checkbox" aria-label={`Chọn ngày ${row.lunarDay}`} checked={selected.has(row.lunarDay)} onChange={() => toggle(row.lunarDay)} /></td>
            <td className="p-1">{String(row.lunarDay).padStart(2, '0')}</td>
            <td className="p-1">{formatSolar(row.solarDate)}</td>
            <td className="p-1">{row.palaceName}</td>
            <td className="p-1 text-center">{row.counts.Lộc}</td><td className="p-1 text-center">{row.counts.Quyền}</td>
            <td className="p-1 text-center">{row.counts.Khoa}</td><td className="p-1 text-center">{row.counts.Kỵ}</td>
            <td className="p-1">
              <details><summary className="cursor-pointer">{row.total} hóa{row.combinations.length ? ' · ' + row.combinations.join(', ') : ''}</summary>
                <ul className="text-xs">{row.transformations.map((item, index) =>
                  <li key={index}>{LAYER_LABELS[item.layer]}: Hóa {item.type} · {item.star}</li>)}</ul>
              </details>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs opacity-70">Chưa áp trọng số lợi – hại: bảng chỉ đếm và gọi tên tổ hợp Tứ Hóa tại cung Nhật hạn.</p>
      {authenticatedUser ? <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[220px] flex-1 flex-col text-xs">Ghi chú chung cho các ngày đã chọn
          <input className="rounded border border-white/20 bg-transparent p-1 text-sm" value={note} maxLength={4000} onChange={(event) => setNote(event.target.value)} />
        </label>
        <button type="button" disabled={busy || !selected.size} onClick={save}
          className="rounded-lg bg-amber-200 px-3 py-1.5 text-sm font-semibold text-slate-950 disabled:opacity-40">
          {busy ? 'Đang lưu…' : `Lưu ${selected.size || ''} ngày vào lịch ứng hạn`}
        </button>
        <button type="button" onClick={() => navigateTo('/lich-ung-han')} className="rounded-lg border border-amber-900/40 px-3 py-1.5 text-sm">Mở lịch ứng hạn</button>
      </div> : <p className="text-sm">Đăng nhập để lưu ngày ứng hạn vào lịch.</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </>}
  </section>;
}
