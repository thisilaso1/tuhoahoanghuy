import { calculateDailyLimits, type DailyLimitRow } from './dailyLimits';
import { calculateAnnualLimitState, type MonthlyLimitMethod } from './annualLimits';
import { getYearCanChi } from './lunarCalendar';
import { calculateAllFlyingTransformations, getBirthYearTransformations } from './tuHoaEngine';
import type { NatalChart, TransformationType } from './types';

// Khí hóa Nhật hạn (đặc tả YEU_CAU_TINH_KHI_HOA_NHAT_HAN_KHAM_THIEN).
//
// Khí(P, d) = Sinh niên(P) + Phi nhập Lưu niên(P, d) + Phi nhập Nguyệt hạn(P, d) + điều chỉnh Tự Hóa đã xác định.
// - Một đường phi hóa X từ P sang Q chỉ ghi X vào phi nhập của Q; tại P chỉ lưu phi xuất để truy vết (không cộng, không trừ).
// - Tự Hóa hiển thị riêng, trạng thái "Chưa định lượng" (dự án chưa có quy tắc cộng/trừ đã kiểm chứng), không vào công thức.
// - Không sinh đường phi ngược hay bổ khuyết; không có lớp phi hóa Nhật hạn riêng (engine chưa định nghĩa).
// - Dấu "+" là kết hợp các bản ghi hóa tượng; hai bản ghi độc lập cùng chữ được giữ cả hai; cùng ID chỉ tính một lần.
// Lưu niên: can của cung Lưu niên Mệnh (địa chi năm xem) phi Hóa sang các cung — theo quyết định của người dùng.
// Nguyệt hạn: can của cung Nguyệt hạn (cung khởi Nhật hạn mùng 1) phi Hóa sang các cung — theo quyết định của người dùng.

export const KHI_HOA_RULE_VERSION = 'KHI_HOA_NHAT_HAN_KHAM_THIEN_V3';
export type Letter = 'A' | 'B' | 'C' | 'D';
export const LETTERS: Letter[] = ['A', 'B', 'C', 'D'];
export const LETTER_OF: Record<TransformationType, Letter> = { Lộc: 'A', Quyền: 'B', Khoa: 'C', Kỵ: 'D' };
/** Số tiên thiên tham chiếu Hà Đồ — chỉ để tham chiếu, không phải điểm lợi/hại. */
export const HA_DO_NUMBERS: Record<Letter, number> = { A: 4, B: 2, C: 3, D: 1 };

export type QiLayer = 'SINH_NIEN' | 'LUU_NIEN' | 'NGUYET_HAN' | 'NATAL';
export type QiKind = 'SINH_NIEN' | 'FLIGHT' | 'TU_HOA';
export const QI_LAYER_LABELS: Record<QiLayer, string> = { SINH_NIEN: 'Sinh niên', LUU_NIEN: 'Lưu niên', NGUYET_HAN: 'Nguyệt hạn', NATAL: 'Can cung (gốc)' };

/** Một sự kiện hóa tượng; mọi kết quả tổng hợp được dựng lại từ danh sách này. */
export interface QiEvent {
  id: string;
  letter: Letter;
  type: TransformationType;
  star: string;
  kind: QiKind;
  layer: QiLayer;
  sourcePalaceIndex: number | null; // cung phát (phi hóa / tự hóa)
  targetPalaceIndex: number; // cung nhận / cung tọa
  validity: string; // khung hiệu lực: "gốc", "năm 2026", "tháng 11/2026"
  selfDirection?: 'LY_TAM' | 'HUONG_TAM';
  reason: string;
}

export interface PalaceQi {
  palaceIndex: number;
  /** Các bản ghi vào công thức khí: Sinh niên tọa cung + phi nhập (đã khử trùng ID). */
  terms: QiEvent[];
  /** Phi xuất từ cung này: chỉ để truy vết, không cộng/trừ. */
  outgoing: QiEvent[];
  /** Tự Hóa tại cung: hiển thị riêng, chưa định lượng. */
  selfHoa: QiEvent[];
}

const uniqueById = (events: QiEvent[]) => {
  const seen = new Set<string>();
  return events.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
};
const byLetter = (a: QiEvent, b: QiEvent) => LETTERS.indexOf(a.letter) - LETTERS.indexOf(b.letter);

/** Khí của một cung từ danh sách sự kiện (quy tắc mục 3). */
export function palaceQi(events: QiEvent[], palaceIndex: number): PalaceQi {
  const unique = uniqueById(events);
  return {
    palaceIndex,
    terms: unique.filter((e) => e.targetPalaceIndex === palaceIndex && (e.kind === 'SINH_NIEN' || e.kind === 'FLIGHT'))
      .sort(byLetter),
    outgoing: unique.filter((e) => e.kind === 'FLIGHT' && e.sourcePalaceIndex === palaceIndex && e.targetPalaceIndex !== palaceIndex),
    selfHoa: unique.filter((e) => e.kind === 'TU_HOA' && e.targetPalaceIndex === palaceIndex),
  };
}

export type LetterCounts = Record<Letter, number>;
export const countLetters = (terms: { letter: Letter }[]): LetterCounts => {
  const counts: LetterCounts = { A: 0, B: 0, C: 0, D: 0 };
  for (const t of terms) counts[t.letter] += 1;
  return counts;
};
export const formulaText = (terms: { letter: Letter }[]) => terms.map((t) => t.letter).join(' + ') || '∅';
const countsText = (counts: LetterCounts) => LETTERS.flatMap((l) => Array(counts[l]).fill(l)).join(' + ');

export interface SideComparison {
  identical: boolean; // cùng tổ hợp hóa tượng (không rỗng)
  common: LetterCounts; // đồng tượng
  missingLeft: LetterCounts; // vế trái thiếu so với vế phải
  missingRight: LetterCounts;
  commonText: string;
  missingLeftText: string;
  missingRightText: string;
}

/** Đối chiếu tổ hợp hai vế (mục 5): thiếu = max(vế đối chiếu − vế đang xét, 0); không dùng điểm số. */
export function compareSides(left: { letter: Letter }[], right: { letter: Letter }[]): SideComparison {
  const [l, r] = [countLetters(left), countLetters(right)];
  const map = (f: (x: Letter) => number) => Object.fromEntries(LETTERS.map((x) => [x, f(x)])) as LetterCounts;
  const common = map((x) => Math.min(l[x], r[x]));
  const missingLeft = map((x) => Math.max(r[x] - l[x], 0));
  const missingRight = map((x) => Math.max(l[x] - r[x], 0));
  return {
    identical: left.length > 0 && LETTERS.every((x) => l[x] === r[x]),
    common, missingLeft, missingRight,
    commonText: countsText(common), missingLeftText: countsText(missingLeft), missingRightText: countsText(missingRight),
  };
}

export type Weights = Partial<Record<Letter, number>>;
export interface QiScore { status: 'no_weights' | 'partial' | 'full'; value: number | null; note: string }

/** Điểm = tổng trọng số người dùng nhập theo số lần ghi nhận; không cộng/trừ phi xuất; Tự Hóa chưa định lượng → tạm tính. */
export function scoreQi(qi: Pick<PalaceQi, 'terms' | 'selfHoa'>, weights: Weights): QiScore {
  const needed = [...new Set(qi.terms.map((t) => t.letter))];
  if (needed.some((l) => weights[l] === undefined || Number.isNaN(weights[l]))) {
    return { status: 'no_weights', value: null, note: 'Chưa nhập đủ trọng số cho các hóa tượng có mặt.' };
  }
  const value = qi.terms.reduce((sum, t) => sum + (weights[t.letter] as number), 0);
  return qi.selfHoa.length
    ? { status: 'partial', value, note: 'Tạm tính: có Tự Hóa chưa định lượng.' }
    : { status: 'full', value, note: '' };
}

/** Sự kiện hóa tượng của một tháng Nguyệt hạn theo engine hiện tại. */
export function monthQiEvents(chart: NatalChart, lunarYear: number, lunarMonth: number, method: MonthlyLimitMethod = 'tieu_han'): QiEvent[] {
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? String(index);
  const yearCanChi = getYearCanChi(lunarYear);
  const limits = calculateAnnualLimitState(chart, lunarYear, lunarMonth, method);
  const monthPalace = limits.monthlyLimits[lunarMonth - 1].branchIndex;
  const yearPalace = chart.palaces.find((p) => p.branch === yearCanChi.branch)?.index ?? null;
  const events: QiEvent[] = [];
  for (const t of getBirthYearTransformations(chart, 'kham_thien')) {
    events.push({ id: `SN:${t.type}:${t.star}`, letter: LETTER_OF[t.type], type: t.type, star: t.star, kind: 'SINH_NIEN', layer: 'SINH_NIEN',
      sourcePalaceIndex: null, targetPalaceIndex: t.palaceIndex, validity: 'gốc',
      reason: `Sinh niên ${t.type} (${t.star}) tọa ${name(t.palaceIndex)}` });
  }
  const edges = calculateAllFlyingTransformations(chart, 'kham_thien');
  // Lưu niên: can của cung Lưu niên Mệnh (cung mang địa chi năm xem) phi Hóa sang cung nhận (đã chốt với người dùng; không dùng can năm).
  // Đường hóa vào chính cung đó là Tự Hóa ly tâm — hiển thị riêng, không ghi thêm như phi nhập.
  for (const e of edges.filter((x) => x.sourcePalaceIndex === yearPalace && x.targetPalaceIndex !== yearPalace)) {
    events.push({ id: `LN:${lunarYear}:${e.type}:${e.star}`, letter: LETTER_OF[e.type], type: e.type, star: e.star, kind: 'FLIGHT', layer: 'LUU_NIEN',
      sourcePalaceIndex: yearPalace, targetPalaceIndex: e.targetPalaceIndex, validity: `năm ${lunarYear}`,
      reason: `Lưu niên: cung ${e.sourcePalaceName} (Lưu Mệnh ${yearCanChi.branch}) can ${e.sourceStem} phi ${e.type} (${e.star}) nhập ${e.targetPalaceName}` });
  }
  // Nguyệt hạn: can của chính cung Nguyệt hạn phi Hóa sang cung nhận (đã chốt với người dùng; không dùng can tháng).
  // Đường can cung Nguyệt hạn hóa vào chính nó là Tự Hóa ly tâm — đã hiển thị riêng, không ghi thêm như phi nhập.
  for (const e of edges.filter((x) => x.sourcePalaceIndex === monthPalace && x.targetPalaceIndex !== monthPalace)) {
    events.push({ id: `NH:${lunarYear}-${lunarMonth}:${e.type}:${e.star}`, letter: LETTER_OF[e.type], type: e.type, star: e.star, kind: 'FLIGHT', layer: 'NGUYET_HAN',
      sourcePalaceIndex: monthPalace, targetPalaceIndex: e.targetPalaceIndex, validity: `tháng ${lunarMonth}/${lunarYear}`,
      reason: `Nguyệt hạn: cung ${e.sourcePalaceName} can ${e.sourceStem} phi ${e.type} (${e.star}) nhập ${e.targetPalaceName}` });
  }
  for (const e of edges) {
    if (e.mode === 'flying') continue;
    // Ly tâm: tự hóa tại cung phát. Hướng tâm: can cung đối phóng vào cung này — ghi tại cung nhận, không coi là phi nhập.
    events.push({ id: e.id, letter: LETTER_OF[e.type], type: e.type, star: e.star, kind: 'TU_HOA', layer: 'NATAL',
      sourcePalaceIndex: e.sourcePalaceIndex, targetPalaceIndex: e.mode === 'ly_tam' ? e.sourcePalaceIndex : e.targetPalaceIndex,
      validity: 'gốc', selfDirection: e.mode === 'ly_tam' ? 'LY_TAM' : 'HUONG_TAM', reason: e.description });
  }
  return events;
}

export interface PairResult { partner: number; left: PalaceQi; right: PalaceQi; comparison: SideComparison; link: string }
export interface DayQi {
  row: DailyLimitRow;
  palace: PalaceQi; // cung Nhật hạn
  received: Letter[]; // chữ phi nhập (Lưu niên / Nguyệt hạn) tại cung Nhật hạn
  pairs: PairResult[];
}
export interface MonthQi {
  ruleVersion: string;
  lunarYear: number;
  lunarMonth: number;
  monthStartBranchIndex: number;
  events: QiEvent[];
  palaces: PalaceQi[]; // khí của cả 12 cung trong tháng (lớp năm/tháng không đổi theo ngày)
  days: DayQi[];
}

/** Bảng khí hóa từng ngày Nhật hạn của một tháng âm lịch (không nhuận) theo cách an Nhật hạn hiện có. */
export function calculateMonthQi(chart: NatalChart, lunarYear: number, lunarMonth: number, method: MonthlyLimitMethod = 'tieu_han'): MonthQi {
  const daily = calculateDailyLimits(chart, lunarYear, lunarMonth, method);
  const events = monthQiEvents(chart, lunarYear, lunarMonth, method);
  const palaces = chart.palaces.map((p) => palaceQi(events, p.index)).sort((a, b) => a.palaceIndex - b.palaceIndex);
  const qiOf = (index: number) => palaces.find((p) => p.palaceIndex === index)!;
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? String(index);
  // Cặp đối chiếu: cung có đường phi hóa thực tế (can cung gốc) nối với cung Nhật hạn, theo chiều bất kỳ.
  const edges = calculateAllFlyingTransformations(chart, 'kham_thien').filter((e) => e.mode !== 'ly_tam');
  const partners = (index: number) => {
    const map = new Map<number, string[]>();
    for (const e of edges) {
      if (e.sourcePalaceIndex === index) map.set(e.targetPalaceIndex, [...(map.get(e.targetPalaceIndex) ?? []), `${name(index)} phi ${e.type} → ${e.targetPalaceName}`]);
      if (e.targetPalaceIndex === index) map.set(e.sourcePalaceIndex, [...(map.get(e.sourcePalaceIndex) ?? []), `${e.sourcePalaceName} phi ${e.type} → ${name(index)}`]);
    }
    return [...map.entries()];
  };
  const days = daily.rows.map((row): DayQi => {
    const palace = qiOf(row.branchIndex);
    const pairs = partners(row.branchIndex).map(([partner, links]) => {
      const right = qiOf(partner);
      return { partner, left: palace, right, comparison: compareSides(palace.terms, right.terms), link: links.join('; ') };
    }).sort((a, b) => Number(b.comparison.identical) - Number(a.comparison.identical) || a.partner - b.partner);
    return { row, palace, received: palace.terms.filter((t) => t.kind === 'FLIGHT').map((t) => t.letter), pairs };
  });
  return { ruleVersion: KHI_HOA_RULE_VERSION, lunarYear, lunarMonth, monthStartBranchIndex: daily.monthStartBranchIndex, events, palaces, days };
}
