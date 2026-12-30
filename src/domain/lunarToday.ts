import { lunarToSolar, solarToLunar } from './lunarCalendar';

const iso = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** Ngày âm lịch của hôm nay (theo giờ trên máy). */
export function lunarToday(now = new Date()) {
  return solarToLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
}

/** Ngày xét hạn mặc định (dương lịch, YYYY-MM-DD): hôm nay nếu nằm trong tháng âm đang xem, nếu không thì mùng 1 tháng đó. */
export function defaultReviewDate(lunarYear: number, lunarMonth: number, now = new Date()): string | null {
  const today = lunarToday(now);
  if (today.lYear === lunarYear && today.lMonth === lunarMonth && !today.isLeap) return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  try { const s = lunarToSolar(1, lunarMonth, lunarYear, false); return iso(s.year, s.month, s.day); } catch { return null; }
}
