// Tiết khí theo kinh độ biểu kiến Mặt Trời (Meeus, Astronomical Algorithms ch. 25, độ chính xác ~0,01° ≈ vài phút).
// Thời điểm giao tiết tìm bằng chia đôi trên trục thời gian; múi giờ nghiệp vụ UTC+7.

export const SOLAR_TERMS = [
  'Xuân Phân', 'Thanh Minh', 'Cốc Vũ', 'Lập Hạ', 'Tiểu Mãn', 'Mang Chủng', 'Hạ Chí', 'Tiểu Thử', 'Đại Thử', 'Lập Thu', 'Xử Thử', 'Bạch Lộ',
  'Thu Phân', 'Hàn Lộ', 'Sương Giáng', 'Lập Đông', 'Tiểu Tuyết', 'Đại Tuyết', 'Đông Chí', 'Tiểu Hàn', 'Đại Hàn', 'Lập Xuân', 'Vũ Thủy', 'Kinh Trập',
] as const;
export type SolarTermName = (typeof SOLAR_TERMS)[number];

const DAY_MS = 86_400_000;
const UNIX_EPOCH_JD = 2440587.5;
const rad = Math.PI / 180;
const norm360 = (x: number) => ((x % 360) + 360) % 360;
/** Hiệu góc chuẩn hóa về (-180, 180]. */
const diff = (a: number, b: number) => { const d = norm360(a - b); return d > 180 ? d - 360 : d; };

/** ΔT = TT − UT (giây), đa thức NASA (Espenak–Meeus). */
function deltaTSeconds(year: number): number {
  const t = year - 2000;
  if (year >= 2005 && year < 2050) return 62.92 + 0.32217 * t + 0.005589 * t * t;
  if (year >= 1986 && year < 2005) return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5;
  if (year >= 1961 && year < 1986) { const u = year - 1975; return 45.45 + 1.067 * u - u * u / 260 - u ** 3 / 718; }
  if (year >= 1941 && year < 1961) { const u = year - 1950; return 29.07 + 0.407 * u - u * u / 233 + u ** 3 / 2547; }
  if (year >= 2050 && year < 2150) return -20 + 32 * ((year - 1820) / 100) ** 2 - 0.5628 * (2150 - year);
  const u = (year - 1820) / 100;
  return -20 + 32 * u * u;
}

/** Kinh độ biểu kiến Mặt Trời (độ) tại một thời điểm UTC (ms). */
export function apparentSolarLongitude(utcMs: number): number {
  const year = new Date(utcMs).getUTCFullYear();
  const jde = utcMs / DAY_MS + UNIX_EPOCH_JD + deltaTSeconds(year) / 86400;
  const T = (jde - 2451545.0) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M * rad)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M * rad) + 0.000289 * Math.sin(3 * M * rad);
  const omega = 125.04 - 1934.136 * T;
  return norm360(L0 + C - 0.00569 - 0.00478 * Math.sin(omega * rad));
}

export const termIndexAt = (utcMs: number) => Math.floor(apparentSolarLongitude(utcMs) / 15) % 24;

/** Thời điểm (UTC ms) Mặt Trời đạt kinh độ `target`, gần `approxMs` (± 20 ngày). */
export function findLongitudeMoment(target: number, approxMs: number): number {
  let lo = approxMs - 20 * DAY_MS;
  let hi = approxMs + 20 * DAY_MS;
  if (diff(apparentSolarLongitude(lo), target) >= 0 || diff(apparentSolarLongitude(hi), target) < 0) {
    throw new RangeError('Không tìm được thời điểm giao tiết.');
  }
  while (hi - lo > 500) {
    const mid = (lo + hi) / 2;
    if (diff(apparentSolarLongitude(mid), target) < 0) lo = mid; else hi = mid;
  }
  // Giây nguyên đầu tiên mà kinh độ đã đạt target (xác định, không phụ thuộc điểm đoán ban đầu).
  let s = Math.floor(lo / 1000) * 1000;
  while (diff(apparentSolarLongitude(s), target) < 0) s += 1000;
  while (diff(apparentSolarLongitude(s - 1000), target) >= 0) s -= 1000;
  return s;
}

export interface SolarTermInfo {
  index: number; // 0 = Xuân Phân
  name: SolarTermName;
  longitude: number; // kinh độ biểu kiến tại thời điểm xét (độ, làm tròn 0,001)
  startUtcMs: number;
  nextName: SolarTermName;
  nextUtcMs: number;
}

export function solarTermAt(utcMs: number): SolarTermInfo {
  const longitude = apparentSolarLongitude(utcMs);
  const index = Math.floor(longitude / 15) % 24;
  const start = index * 15;
  const next = ((index + 1) % 24) * 15;
  const startUtcMs = findLongitudeMoment(start, utcMs - (diff(longitude, start) / 0.9856) * DAY_MS);
  const nextUtcMs = findLongitudeMoment(next, utcMs + (diff(next, longitude) / 0.9856) * DAY_MS);
  return { index, name: SOLAR_TERMS[index], longitude: Math.round(longitude * 1000) / 1000, startUtcMs, nextName: SOLAR_TERMS[(index + 1) % 24], nextUtcMs };
}

/** Thời điểm Lập Xuân (315°) của một năm dương lịch, UTC ms. */
export const lapXuanUtcMs = (year: number) => findLongitudeMoment(315, Date.UTC(year, 1, 4));
