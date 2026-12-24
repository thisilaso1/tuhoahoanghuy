import { useMemo } from 'react';
import { DailyLimitTable } from '../chart/DailyLimitTable';
import type { MonthlyLimitMethod } from '../../domain/annualLimits';
import { generateNatalChart } from '../../domain/tuViEngine';
import type { BirthInput, NatalChart } from '../../domain/types';

export interface NhatHanParams {
  birth: BirthInput;
  year: number;
  month: number;
  method: MonthlyLimitMethod;
}

/** Link to the Nhật hạn page of a chart and lunar month; opened in a new tab from the limit lookup. */
export function buildNhatHanUrl(chart: NatalChart, year: number, month: number, method: MonthlyLimitMethod): string {
  const query = new URLSearchParams({
    name: chart.name, date: chart.solarDate, time: chart.time, gender: chart.gender,
    year: String(year), month: String(month), method,
  });
  return '/nhat-han?' + query.toString();
}

export function parseNhatHanParams(search: string): NhatHanParams | null {
  const query = new URLSearchParams(search);
  const year = Number(query.get('year'));
  const month = Number(query.get('month'));
  const date = query.get('date') ?? '';
  const time = query.get('time') ?? '';
  const gender = query.get('gender');
  const method = query.get('method') === 'fixed_branch' ? 'fixed_branch' : 'tieu_han';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || (gender !== 'Nam' && gender !== 'Nữ')
      || !Number.isInteger(year) || year < 1800 || year > 2199 || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  return { birth: { name: query.get('name') || 'Vô Danh', date, time, gender, calendar: 'solar', isLeapMonth: false, forecastYear: year },
    year, month, method };
}

/** Standalone Nhật hạn page: the table of one lunar month, with previous / next month. */
export function NhatHanView() {
  const params = useMemo(() => parseNhatHanParams(window.location.search), []);
  const chart = useMemo(() => {
    if (!params) return null;
    try { return generateNatalChart(params.birth); } catch { return null; }
  }, [params]);

  if (!params || !chart) {
    return <main className="mx-auto max-w-4xl p-4"><h1 className="text-xl font-semibold">Nhật hạn</h1>
      <p className="mt-2 text-sm">Đường dẫn thiếu thông tin lá số. Mở Nhật hạn từ biểu tượng lịch ở khung tra hạn trong Mệnh bàn (Khâm Thiên).</p></main>;
  }
  const go = (delta: number) => {
    let { year, month } = params;
    month += delta;
    if (month < 1) { month = 12; year -= 1; }
    if (month > 12) { month = 1; year += 1; }
    window.location.search = new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(window.location.search)),
      year: String(year), month: String(month) }).toString();
  };
  return <main className="mx-auto max-w-5xl space-y-3 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-xl font-semibold">Nhật hạn · {chart.name}</h1>
      <span className="text-sm opacity-80">{chart.gender} · {chart.solarDate.split('-').reverse().join('/')} {chart.time}</span>
      <div className="flex gap-2 text-sm">
        <button type="button" onClick={() => go(-1)} className="rounded border border-white/20 px-2 py-1">‹ Tháng trước</button>
        <button type="button" onClick={() => go(1)} className="rounded border border-white/20 px-2 py-1">Tháng sau ›</button>
      </div>
    </div>
    <DailyLimitTable chart={chart} lunarYear={params.year} lunarMonth={params.month} method={params.method} isLeap={false} />
  </main>;
}
