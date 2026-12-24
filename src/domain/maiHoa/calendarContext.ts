// CalendarContextService: lịch pháp tại ngày giờ lập quẻ (Asia/Ho_Chi_Minh, UTC+7).
// - Ngày Can Chi đổi lúc 00:00 giờ Việt Nam; giờ Tý 23:00–00:59.
// - Giờ Tý muộn (23:00–23:59) lấy Can giờ theo Can ngày kế tiếp (Ngũ Thử Độn), ngày Can Chi vẫn giữ ngày hiện tại.
// - Nguyệt kiến theo tiết khí (Dần từ Lập Xuân ...), năm Lục Hào theo năm tiết khí (đổi tại Lập Xuân).
import { getDayCanChi, getHourBranch, getHourCanChi, getYearCanChi, solarToLunar } from '../lunarCalendar';
import { BRANCHES, STEMS, type Branch, type Stem } from '../types';
import type { Element } from './hexagramCatalog';
import { solarTermAt, type SolarTermName } from './solarTerms';

export const TIMEZONE = 'Asia/Ho_Chi_Minh';
const OFFSET_HOURS = 7;

export const BRANCH_ELEMENT: Record<Branch, Element> = {
  Tý: 'Thủy', Hợi: 'Thủy', Dần: 'Mộc', Mão: 'Mộc', Tỵ: 'Hỏa', Ngọ: 'Hỏa', Thân: 'Kim', Dậu: 'Kim',
  Thìn: 'Thổ', Tuất: 'Thổ', Sửu: 'Thổ', Mùi: 'Thổ',
};

export interface CanChi { stem: Stem; branch: Branch }
export interface LocalDateTime { year: number; month: number; day: number; hour: number; minute: number; second: number }

export interface CalendarContext {
  timezone: typeof TIMEZONE;
  utcOffset: '+07:00';
  castingLocalDateTime: string; // YYYY-MM-DDTHH:mm:ss
  castingAtUtc: string; // ISO
  lunar: { day: number; month: number; year: number; isLeap: boolean };
  hourBranch: Branch;
  hour: CanChi;
  day: CanChi;
  month: CanChi; // tháng tiết khí
  year: CanChi; // năm tiết khí (đổi tại Lập Xuân)
  lunarYear: CanChi; // năm âm lịch (đổi tại Tết)
  solarTerm: { name: SolarTermName; longitude: number; startLocal: string; nextName: SolarTermName; nextLocal: string };
  dayGod: { branch: Branch; element: Element }; // Nhật thần
  monthCommander: { branch: Branch; element: Element }; // Nguyệt lệnh / Nguyệt kiến
  dayCycleIndex: number; // 0 = Giáp Tý
  voidBranches: [Branch, Branch]; // Tuần Không
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export const formatLocal = (t: LocalDateTime) =>
  `${pad(t.year, 4)}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}`;

/** Phân tích `YYYY-MM-DDTHH:mm[:ss]` (giờ Việt Nam); trả null khi sai định dạng hoặc ngày không tồn tại. */
export function parseLocalDateTime(value: unknown): LocalDateTime | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const [year, month, day, hour, minute, second] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number);
  if (year < 1800 || year > 2199 || hour > 23 || minute > 59 || second > 59) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day, hour, minute, second };
}

export const localToUtcMs = (t: LocalDateTime) =>
  Date.UTC(t.year, t.month - 1, t.day, t.hour - OFFSET_HOURS, t.minute, t.second);
export function utcMsToLocal(ms: number): LocalDateTime {
  const d = new Date(ms + OFFSET_HOURS * 3600_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
}

/** Thời điểm hiện tại theo giờ Việt Nam. */
export const nowLocal = (nowMs = Date.now()) => utcMsToLocal(nowMs);

/** Ngũ Hổ Độn: Can tháng Dần theo Can năm; `monthOffset` 0 = Dần ... 11 = Sửu. */
function monthStem(yearStem: Stem, monthOffset: number): Stem {
  const tigerStem = ((STEMS.indexOf(yearStem) % 5) * 2 + 2) % 10;
  return STEMS[(tigerStem + monthOffset) % 10];
}

const cycleIndex = (c: CanChi) => {
  const s = STEMS.indexOf(c.stem);
  const b = BRANCHES.indexOf(c.branch);
  for (let i = 0; i < 60; i++) if (i % 10 === s && i % 12 === b) return i;
  throw new RangeError('Can Chi không hợp lệ.');
};

/** Hai chi Tuần Không của tuần (10 ngày) chứa ngày Can Chi. */
export function voidBranchesOf(day: CanChi): [Branch, Branch] {
  const start = cycleIndex(day) - (cycleIndex(day) % 10);
  return [BRANCHES[(start + 10) % 12], BRANCHES[(start + 11) % 12]];
}

export function buildCalendarContext(castingLocalDateTime: string): CalendarContext {
  const t = parseLocalDateTime(castingLocalDateTime);
  if (!t) throw new RangeError('Ngày giờ lập quẻ không hợp lệ.');
  const utcMs = localToUtcMs(t);
  const lunarRaw = solarToLunar(t.day, t.month, t.year);
  const day = getDayCanChi(t.year, t.month, t.day, 0);
  let hourDayStem = day.stem;
  if (t.hour >= 23) {
    const next = utcMsToLocal(Date.UTC(t.year, t.month - 1, t.day + 1, 12 - OFFSET_HOURS));
    hourDayStem = getDayCanChi(next.year, next.month, next.day, 0).stem;
  }
  const hour = getHourCanChi(hourDayStem, t.hour, t.minute);
  const term = solarTermAt(utcMs);
  // Tháng tiết khí: Lập Xuân (315°) mở tháng Dần, mỗi tiết (jie) cách 30°.
  const monthOffset = Math.floor((((term.longitude - 315) % 360) + 360) % 360 / 30);
  const solarYear = t.month <= 2 && term.longitude >= 270 && term.longitude < 315 ? t.year - 1 : t.year;
  const year = getYearCanChi(solarYear);
  const month: CanChi = { stem: monthStem(year.stem, monthOffset), branch: BRANCHES[(2 + monthOffset) % 12] };
  const dayIndex = cycleIndex(day);
  return {
    timezone: TIMEZONE,
    utcOffset: '+07:00',
    castingLocalDateTime: formatLocal(t),
    castingAtUtc: new Date(utcMs).toISOString(),
    lunar: { day: lunarRaw.lDay, month: lunarRaw.lMonth, year: lunarRaw.lYear, isLeap: lunarRaw.isLeap },
    hourBranch: getHourBranch(t.hour, t.minute),
    hour,
    day,
    month,
    year,
    lunarYear: getYearCanChi(lunarRaw.lYear),
    solarTerm: {
      name: term.name, longitude: term.longitude,
      startLocal: formatLocal(utcMsToLocal(term.startUtcMs)), nextName: term.nextName, nextLocal: formatLocal(utcMsToLocal(term.nextUtcMs)),
    },
    dayGod: { branch: day.branch, element: BRANCH_ELEMENT[day.branch] },
    monthCommander: { branch: month.branch, element: BRANCH_ELEMENT[month.branch] },
    dayCycleIndex: dayIndex,
    voidBranches: voidBranchesOf(day),
  };
}

