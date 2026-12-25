import { calculateDailyLimits, collectLayeredTransformations, type DailyLimitRow } from './dailyLimits';
import { calculateAnnualLimitState, type MonthlyLimitMethod } from './annualLimits';
import { getYearCanChi } from './lunarCalendar';
import { calculateAllFlyingTransformations, getBirthYearTransformations } from './tuHoaEngine';
import type { NatalChart, TransformationType } from './types';

// Khí hóa Nhật hạn (đặc tả YEU_CAU_TINH_KHI_HOA_NHAT_HAN_KHAM_THIEN).
//
// Khí(P, d) = Sinh niên(P) + Phi nhập Đại hạn + Phi nhập Lưu niên + Phi nhập Nguyệt hạn [+ Phi nhập Lưu nhật, tùy chọn].
// Giáo trình Đại Hoa (Tam tài, tr.69–70): xem lưu nguyệt thì Đại hạn = thiên, Lưu niên = địa, Lưu nguyệt = nhân;
// xem lưu nhật thì Lưu niên = thiên, Lưu nguyệt = địa, Lưu nhật = nhân (ứng số). Sinh niên là "thể", luôn giữ.
// - Một đường phi hóa X từ P sang Q chỉ ghi X vào phi nhập của Q; tại P chỉ lưu phi xuất để truy vết (không cộng, không trừ).
// - Tự Hóa hiển thị riêng, trạng thái "Chưa định lượng" (dự án chưa có quy tắc cộng/trừ đã kiểm chứng), không vào công thức.
// - Không sinh đường phi ngược hay bổ khuyết. Lớp Lưu nhật (can cung Nhật hạn phi đi) chỉ tính khi người dùng bật.
// - Dấu "+" là kết hợp các bản ghi hóa tượng; hai bản ghi độc lập cùng chữ được giữ cả hai; cùng ID chỉ tính một lần.
// Lưu niên: can của cung Lưu niên Mệnh (địa chi năm xem) phi Hóa sang các cung — theo quyết định của người dùng.
// Nguyệt hạn: can của cung Nguyệt hạn (cung khởi Nhật hạn mùng 1) phi Hóa sang các cung — theo quyết định của người dùng.
// Đại hạn: can của cung Đại hạn đang hành phi Hóa sang các cung. Lưu nhật: can của cung Nhật hạn ngày đó phi Hóa sang các cung.
// Đối chiếu (Tam tượng nhất vật, tr.71–72): đơn tượng không thành vật; song tượng (≥2) mới thành vật đối; tam tượng (≥3) định cát hung;
// "đơn tượng đồng tổ bất đồng cung" (A–D hoặc B–C ở hai cung) cũng là song tượng.

export const KHI_HOA_RULE_VERSION = 'KHI_HOA_NHAT_HAN_KHAM_THIEN_V4';
export type Letter = 'A' | 'B' | 'C' | 'D';
export const LETTERS: Letter[] = ['A', 'B', 'C', 'D'];
export const LETTER_OF: Record<TransformationType, Letter> = { Lộc: 'A', Quyền: 'B', Khoa: 'C', Kỵ: 'D' };
/** Số tiên thiên tham chiếu Hà Đồ — chỉ để tham chiếu, không phải điểm lợi/hại. */
export const HA_DO_NUMBERS: Record<Letter, number> = { A: 4, B: 2, C: 3, D: 1 };

export type QiLayer = 'SINH_NIEN' | 'DAI_HAN' | 'LUU_NIEN' | 'NGUYET_HAN' | 'LUU_NHAT' | 'NATAL';
export type QiKind = 'SINH_NIEN' | 'FLIGHT' | 'TU_HOA';
export const QI_LAYER_LABELS: Record<QiLayer, string> = {
  SINH_NIEN: 'Sinh niên', DAI_HAN: 'Đại hạn', LUU_NIEN: 'Lưu niên', NGUYET_HAN: 'Nguyệt hạn', LUU_NHAT: 'Lưu nhật', NATAL: 'Can cung (gốc)',
};
export const QI_LAYER_SHORT: Record<QiLayer, string> = { SINH_NIEN: 'SN', DAI_HAN: 'ĐH', LUU_NIEN: 'LN', NGUYET_HAN: 'NH', LUU_NHAT: 'Nhật', NATAL: 'Gốc' };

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
  /** Số tượng ít nhất của hai vế: 'don' (<2), 'song' (2), 'tam' (≥3). */
  tier: 'don' | 'song' | 'tam';
  /** Đơn tượng đồng tổ bất đồng cung: vế trái có một chữ, vế phải có chữ cùng nhóm còn lại (A–D, B–C). */
  dongTo: string[];
}

const GROUP_PARTNER: Record<Letter, Letter> = { A: 'D', D: 'A', B: 'C', C: 'B' };
const DONG_TO_TEXT: Record<string, string> = { AD: 'Lộc theo Kỵ (Lộc nhân Kỵ quả)', BC: 'Quyền – Khoa đồng tổ' };

export type StarCriterion = 'song' | 'tam' | 'song_or_dong_to';
export const STAR_CRITERION_LABELS: Record<StarCriterion, string> = {
  song: 'Đồng nhất, mỗi vế ≥ 2 tượng (song tượng)',
  tam: 'Đồng nhất, mỗi vế ≥ 3 tượng (tam tượng)',
  song_or_dong_to: 'Song tượng đồng nhất hoặc đồng tổ bất đồng cung',
};
/** Cặp có đạt điều kiện đánh dấu ngày ứng hạn tiềm năng không (đơn tượng không bao giờ đạt). */
export function pairQualifies(c: SideComparison, criterion: StarCriterion): boolean {
  if (criterion === 'tam') return c.identical && c.tier === 'tam';
  if (criterion === 'song') return c.identical && c.tier !== 'don';
  return (c.identical && c.tier !== 'don') || c.dongTo.length > 0;
}

/** Đối chiếu tổ hợp hai vế (mục 5): thiếu = max(vế đối chiếu − vế đang xét, 0); không dùng điểm số. */
export function compareSides(left: { letter: Letter }[], right: { letter: Letter }[]): SideComparison {
  const [l, r] = [countLetters(left), countLetters(right)];
  const map = (f: (x: Letter) => number) => Object.fromEntries(LETTERS.map((x) => [x, f(x)])) as LetterCounts;
  const common = map((x) => Math.min(l[x], r[x]));
  const missingLeft = map((x) => Math.max(r[x] - l[x], 0));
  const missingRight = map((x) => Math.max(l[x] - r[x], 0));
  const least = Math.min(left.length, right.length);
  const dongTo: string[] = [];
  for (const x of LETTERS) {
    const y = GROUP_PARTNER[x];
    if (l[x] > 0 && r[y] > 0 && l[y] === 0 && r[x] === 0) dongTo.push(`${x} ↔ ${y}: ${DONG_TO_TEXT[[x, y].sort().join('')]}`);
  }
  return {
    identical: left.length > 0 && LETTERS.every((x) => l[x] === r[x]),
    common, missingLeft, missingRight,
    commonText: countsText(common), missingLeftText: countsText(missingLeft), missingRightText: countsText(missingRight),
    tier: least >= 3 ? 'tam' : least >= 2 ? 'song' : 'don', dongTo,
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
export interface QiOptions { includeDecade?: boolean; includeDaily?: boolean }

const flightEvent = (e: ReturnType<typeof calculateAllFlyingTransformations>[number], layer: QiLayer, id: string, validity: string, label: string): QiEvent => ({
  id, letter: LETTER_OF[e.type], type: e.type, star: e.star, kind: 'FLIGHT', layer, sourcePalaceIndex: e.sourcePalaceIndex, targetPalaceIndex: e.targetPalaceIndex,
  validity, reason: `${label}: cung ${e.sourcePalaceName} can ${e.sourceStem} phi ${e.type} (${e.star}) nhập ${e.targetPalaceName}`,
});
/** Phi hóa của can một cung sang các cung khác (bỏ đường hóa vào chính nó — đó là Tự Hóa, hiển thị riêng). */
const flightsFrom = (chart: NatalChart, palace: number | null) => (palace === null ? [] :
  calculateAllFlyingTransformations(chart, 'kham_thien').filter((x) => x.sourcePalaceIndex === palace && x.targetPalaceIndex !== palace));

/** Lớp Lưu nhật của một ngày: can của cung Nhật hạn phi Hóa sang các cung (tầng "nhân" — ứng số). */
export function dayQiEvents(chart: NatalChart, row: DailyLimitRow): QiEvent[] {
  return flightsFrom(chart, row.branchIndex).map((e) => flightEvent(e, 'LUU_NHAT', `LNH:${row.solarDate}:${e.type}:${e.star}`,
    `ngày ${row.lunarDay}/${row.lunarMonth}`, 'Lưu nhật'));
}

export function monthQiEvents(chart: NatalChart, lunarYear: number, lunarMonth: number, method: MonthlyLimitMethod = 'tieu_han', options: QiOptions = {}): QiEvent[] {
  const { includeDecade = true } = options;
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
  if (includeDecade) {
    const { decadePalaceIndex } = collectLayeredTransformations(chart, lunarYear, lunarMonth);
    for (const e of flightsFrom(chart, decadePalaceIndex)) {
      events.push(flightEvent(e, 'DAI_HAN', `DH:${decadePalaceIndex}:${e.type}:${e.star}`, `đại hạn (năm ${lunarYear})`, 'Đại hạn'));
    }
  }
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
  received: Letter[]; // chữ phi nhập tại cung Nhật hạn
  pairs: PairResult[];
  palaces: PalaceQi[]; // khí 12 cung tại ngày này (có Lưu nhật nếu bật)
  dailyEvents: QiEvent[]; // lớp Lưu nhật (rỗng nếu không bật)
}
export interface MonthQi {
  ruleVersion: string;
  lunarYear: number;
  lunarMonth: number;
  monthStartBranchIndex: number;
  events: QiEvent[];
  palaces: PalaceQi[]; // khí của cả 12 cung trong tháng, chưa gồm Lưu nhật
  days: DayQi[];
  options: Required<QiOptions>;
}

/** Bảng khí hóa từng ngày Nhật hạn của một tháng âm lịch (không nhuận) theo cách an Nhật hạn hiện có. */
export function calculateMonthQi(chart: NatalChart, lunarYear: number, lunarMonth: number, method: MonthlyLimitMethod = 'tieu_han',
  options: QiOptions = {}): MonthQi {
  const resolved = { includeDecade: options.includeDecade ?? true, includeDaily: options.includeDaily ?? false };
  const daily = calculateDailyLimits(chart, lunarYear, lunarMonth, method);
  const events = monthQiEvents(chart, lunarYear, lunarMonth, method, resolved);
  const build = (list: QiEvent[]) => chart.palaces.map((p) => palaceQi(list, p.index)).sort((a, b) => a.palaceIndex - b.palaceIndex);
  const palaces = build(events);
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
    const dailyEvents = resolved.includeDaily ? dayQiEvents(chart, row) : [];
    const dayPalaces = dailyEvents.length ? build([...events, ...dailyEvents]) : palaces;
    const qiOf = (index: number) => dayPalaces.find((p) => p.palaceIndex === index)!;
    const palace = qiOf(row.branchIndex);
    const pairs = partners(row.branchIndex).map(([partner, links]) => {
      const right = qiOf(partner);
      return { partner, left: palace, right, comparison: compareSides(palace.terms, right.terms), link: links.join('; ') };
    }).sort((a, b) => Number(b.comparison.identical && b.comparison.tier !== 'don') - Number(a.comparison.identical && a.comparison.tier !== 'don')
      || b.comparison.dongTo.length - a.comparison.dongTo.length || a.partner - b.partner);
    return { row, palace, received: palace.terms.filter((t) => t.kind === 'FLIGHT').map((t) => t.letter), pairs, palaces: dayPalaces, dailyEvents };
  });
  return { ruleVersion: KHI_HOA_RULE_VERSION, lunarYear, lunarMonth, monthStartBranchIndex: daily.monthStartBranchIndex, events, palaces, days, options: resolved };
}
