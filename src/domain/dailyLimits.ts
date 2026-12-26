import { calculateAnnualLimitState, type MonthlyLimitMethod } from './annualLimits';
import { getYearCanChi, lunarToSolar } from './lunarCalendar';
import { getAnnualTransformations, getBirthYearTransformations, getTransformationsForStem } from './tuHoaEngine';
import type { NatalChart, TransformationType } from './types';

// Nhật hạn theo Khâm Thiên Tứ Hóa.
//
// Tứ Hóa tổng hợp = nguyên cục + Đại hạn + Lưu niên + Nguyệt hạn, thống kê riêng Lộc / Quyền / Khoa / Kỵ
// rơi vào từng cung. Mỗi lớp dùng lại đúng hàm Tứ Hóa / Phi Hóa đang có, không tính lại:
//   nguyên cục  -> getBirthYearTransformations (Can năm sinh)
//   Đại hạn     -> getTransformationsForStem với Can của cung Đại hạn đang chạy
//   Lưu niên    -> getAnnualTransformations (Can năm xem)
//   Nguyệt hạn  -> getTransformationsForStem với Can tháng (như "Tứ Hóa lưu nguyệt" trong tra hạn)
// Nhật hạn: mùng 1 âm lịch ở cung khởi Nguyệt hạn của tháng, mỗi ngày tiến một cung theo chiều thuận địa chi.
// Chưa gán trọng số lợi – hại: chỉ đếm và gọi tên tổ hợp.

export const DAILY_LIMIT_PROFILE_ID = 'NHAT_HAN_KHAM_THIEN_TU_NGUYET_HAN_THUAN_V1';
export const TRANSFORMATION_TYPES: TransformationType[] = ['Lộc', 'Quyền', 'Khoa', 'Kỵ'];
export type TransformationLayer = 'NGUYEN_CUC' | 'DAI_HAN' | 'LUU_NIEN' | 'NGUYET_HAN';
export const LAYER_LABELS: Record<TransformationLayer, string> = {
  NGUYEN_CUC: 'Nguyên cục', DAI_HAN: 'Đại hạn', LUU_NIEN: 'Lưu niên', NGUYET_HAN: 'Nguyệt hạn',
};

export type TransformationCounts = Record<TransformationType, number>;

export interface LayeredTransformation {
  layer: TransformationLayer;
  type: TransformationType;
  star: string;
  palaceIndex: number;
}

export interface DailyLimitRow {
  lunarDay: number;
  lunarMonth: number;
  lunarYear: number;
  solarDate: string; // YYYY-MM-DD
  branchIndex: number;
  palaceName: string;
  counts: TransformationCounts;
  total: number;
  combinations: string[];
  transformations: LayeredTransformation[];
}

export interface DailyLimitResult {
  profileId: string;
  lunarYear: number;
  lunarMonth: number;
  lunarAge: number;
  monthStartBranchIndex: number;
  decadePalaceIndex: number | null;
  layers: LayeredTransformation[];
  rows: DailyLimitRow[];
}

const mod12 = (value: number) => ((value % 12) + 12) % 12;
const pad = (value: number) => String(value).padStart(2, '0');
const emptyCounts = (): TransformationCounts => ({ Lộc: 0, Quyền: 0, Khoa: 0, Kỵ: 0 });

/** The four Khâm Thiên layers of Tứ Hóa for a lunar year/month, as given by the existing engine.
 *  Nguyệt hạn hóa theo can của chính cung Nguyệt hạn (như Đại hạn theo can cung Đại hạn), không theo can tháng. */
export function collectLayeredTransformations(chart: NatalChart, lunarYear: number, lunarMonth: number, monthlyMethod: MonthlyLimitMethod = 'tieu_han') {
  const lunarAge = lunarYear - chart.lunarDate.year + 1;
  const decadePalace = chart.palaces.find(({ decade }) => decade.startAge <= lunarAge && lunarAge <= decade.endAge) ?? null;
  const monthPalace = monthLimitPalaceOf(chart, lunarYear, lunarMonth, monthlyMethod);
  const pick = (layer: TransformationLayer, items: { type: TransformationType; star: string; palaceIndex: number }[]) =>
    items.map(({ type, star, palaceIndex }) => ({ layer, type, star, palaceIndex }));
  const layers: LayeredTransformation[] = [
    ...pick('NGUYEN_CUC', getBirthYearTransformations(chart, 'kham_thien')),
    ...(decadePalace ? pick('DAI_HAN', getTransformationsForStem(chart, decadePalace.stem, 'kham_thien')) : []),
    ...pick('LUU_NIEN', getAnnualTransformations(chart, lunarYear, 'kham_thien')),
    ...(monthPalace ? pick('NGUYET_HAN', getTransformationsForStem(chart, monthPalace.stem, 'kham_thien')) : []),
  ];
  return { lunarAge, decadePalaceIndex: decadePalace?.index ?? null, monthPalaceIndex: monthPalace?.index ?? null, monthStem: monthPalace?.stem ?? null, layers };
}

/** Cung Nguyệt hạn của tháng âm (theo phương pháp an Nguyệt hạn đang chọn). */
export function monthLimitPalaceOf(chart: NatalChart, lunarYear: number, lunarMonth: number, monthlyMethod: MonthlyLimitMethod = 'tieu_han') {
  const branchIndex = calculateAnnualLimitState(chart, lunarYear, lunarMonth, monthlyMethod).monthlyLimits[lunarMonth - 1]?.branchIndex;
  return chart.palaces.find((palace) => palace.index === branchIndex) ?? null;
}

/** Number of Lộc / Quyền / Khoa / Kỵ landing in each palace (index 0–11). */
export function countByPalace(layers: LayeredTransformation[]): Record<number, TransformationCounts> {
  const result: Record<number, TransformationCounts> = {};
  for (let index = 0; index < 12; index++) result[index] = emptyCounts();
  for (const item of layers) result[item.palaceIndex][item.type] += 1;
  return result;
}

/** Names of the Tứ Hóa combinations meeting in one palace; descriptive only, no fixed weights. */
export function describeCombination(counts: TransformationCounts): string[] {
  const names: string[] = [];
  for (const type of TRANSFORMATION_TYPES) {
    if (counts[type] >= 2) names.push(`${counts[type] === 2 ? 'Song' : counts[type] === 3 ? 'Tam' : 'Tứ'} ${type}`);
  }
  if (counts.Lộc && counts.Kỵ) names.push('Lộc Kỵ đồng cung');
  if (counts.Quyền && counts.Kỵ) names.push('Quyền Kỵ đồng cung');
  if (counts.Khoa && counts.Kỵ) names.push('Khoa Kỵ đồng cung');
  if (counts.Lộc && counts.Quyền && counts.Khoa && !counts.Kỵ) names.push('Tam hóa cát hội');
  return names;
}

function monthLength(lunarDay30Year: number, lunarMonth: number): number {
  try {
    lunarToSolar(30, lunarMonth, lunarDay30Year, false);
    return 30;
  } catch (error) {
    if (error instanceof RangeError) return 29;
    throw error;
  }
}

/** Daily limits (Nhật hạn) of one lunar month with the aggregated Tứ Hóa at each day's palace. */
export function calculateDailyLimits(
  chart: NatalChart,
  lunarYear: number,
  lunarMonth: number,
  monthlyMethod: MonthlyLimitMethod = 'tieu_han',
): DailyLimitResult {
  if (!Number.isInteger(lunarMonth) || lunarMonth < 1 || lunarMonth > 12) {
    throw new RangeError('Tháng âm lịch phải nằm trong khoảng 1–12.');
  }
  const limits = calculateAnnualLimitState(chart, lunarYear, lunarMonth, monthlyMethod);
  const monthStart = limits.monthlyLimits[lunarMonth - 1].branchIndex;
  const { lunarAge, decadePalaceIndex, layers } = collectLayeredTransformations(chart, lunarYear, lunarMonth, monthlyMethod);
  const counts = countByPalace(layers);
  const palaceByIndex = new Map(chart.palaces.map((palace) => [palace.index, palace]));
  const days = monthLength(lunarYear, lunarMonth);
  const rows = Array.from({ length: days }, (_, offset): DailyLimitRow => {
    const lunarDay = offset + 1;
    const branchIndex = mod12(monthStart + offset);
    const solar = lunarToSolar(lunarDay, lunarMonth, lunarYear, false);
    const palaceCounts = { ...counts[branchIndex] };
    return {
      lunarDay, lunarMonth, lunarYear,
      solarDate: `${solar.year}-${pad(solar.month)}-${pad(solar.day)}`,
      branchIndex,
      palaceName: palaceByIndex.get(branchIndex)?.name ?? '',
      counts: palaceCounts,
      total: TRANSFORMATION_TYPES.reduce((sum, type) => sum + palaceCounts[type], 0),
      combinations: describeCombination(palaceCounts),
      transformations: layers.filter((item) => item.palaceIndex === branchIndex),
    };
  });
  return { profileId: DAILY_LIMIT_PROFILE_ID, lunarYear, lunarMonth, lunarAge, monthStartBranchIndex: monthStart,
    decadePalaceIndex, layers, rows };
}
