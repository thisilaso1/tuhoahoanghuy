// SixLinesService: Nạp Giáp, Lục Thân, Thế/Ứng, Phục thần, Lục Thú, Tuần Không, Vượng suy, Quái thân và thần sát.
import type { Branch, Stem } from '../types';
import { BRANCHES } from '../types';
import { BRANCH_ELEMENT, type CalendarContext } from './calendarContext';
import { type Bit, type Element, type HexagramInfo, type TrigramName, pureHexagramOf } from './hexagramCatalog';

export type Kinship = 'Huynh Đệ' | 'Phụ Mẫu' | 'Tử Tôn' | 'Quan Quỷ' | 'Thê Tài';
export const KINSHIPS: readonly Kinship[] = ['Phụ Mẫu', 'Huynh Đệ', 'Quan Quỷ', 'Thê Tài', 'Tử Tôn'];
export type Beast = 'Thanh Long' | 'Chu Tước' | 'Câu Trần' | 'Đằng Xà' | 'Bạch Hổ' | 'Huyền Vũ';
export const BEASTS: readonly Beast[] = ['Thanh Long', 'Chu Tước', 'Câu Trần', 'Đằng Xà', 'Bạch Hổ', 'Huyền Vũ'];
export type Strength = 'Vượng' | 'Tướng' | 'Hưu' | 'Tù' | 'Tử';
export type ShenShaMark = 'L' | 'M' | 'Q' | 'Đ';

type NaJia = readonly [Stem, Branch];
/** Nạp Giáp: nội quái (hào 1–3) và ngoại quái (hào 4–6), từ dưới lên. */
export const NA_JIA: Record<TrigramName, { inner: readonly NaJia[]; outer: readonly NaJia[] }> = {
  Càn: { inner: [['Giáp', 'Tý'], ['Giáp', 'Dần'], ['Giáp', 'Thìn']], outer: [['Nhâm', 'Ngọ'], ['Nhâm', 'Thân'], ['Nhâm', 'Tuất']] },
  Đoài: { inner: [['Đinh', 'Tỵ'], ['Đinh', 'Mão'], ['Đinh', 'Sửu']], outer: [['Đinh', 'Hợi'], ['Đinh', 'Dậu'], ['Đinh', 'Mùi']] },
  Ly: { inner: [['Kỷ', 'Mão'], ['Kỷ', 'Sửu'], ['Kỷ', 'Hợi']], outer: [['Kỷ', 'Dậu'], ['Kỷ', 'Mùi'], ['Kỷ', 'Tỵ']] },
  Chấn: { inner: [['Canh', 'Tý'], ['Canh', 'Dần'], ['Canh', 'Thìn']], outer: [['Canh', 'Ngọ'], ['Canh', 'Thân'], ['Canh', 'Tuất']] },
  Tốn: { inner: [['Tân', 'Sửu'], ['Tân', 'Hợi'], ['Tân', 'Dậu']], outer: [['Tân', 'Mùi'], ['Tân', 'Tỵ'], ['Tân', 'Mão']] },
  Khảm: { inner: [['Mậu', 'Dần'], ['Mậu', 'Thìn'], ['Mậu', 'Ngọ']], outer: [['Mậu', 'Thân'], ['Mậu', 'Tuất'], ['Mậu', 'Tý']] },
  Cấn: { inner: [['Bính', 'Thìn'], ['Bính', 'Ngọ'], ['Bính', 'Thân']], outer: [['Bính', 'Tuất'], ['Bính', 'Tý'], ['Bính', 'Dần']] },
  Khôn: { inner: [['Ất', 'Mùi'], ['Ất', 'Tỵ'], ['Ất', 'Mão']], outer: [['Quý', 'Sửu'], ['Quý', 'Hợi'], ['Quý', 'Dậu']] },
};

const GENERATES: Record<Element, Element> = { Mộc: 'Hỏa', Hỏa: 'Thổ', Thổ: 'Kim', Kim: 'Thủy', Thủy: 'Mộc' };
const CONTROLS: Record<Element, Element> = { Mộc: 'Thổ', Thổ: 'Thủy', Thủy: 'Hỏa', Hỏa: 'Kim', Kim: 'Mộc' };

/** Lục Thân của hào (hành `line`) so với hành họ quẻ (`self`). */
export function kinshipOf(line: Element, self: Element): Kinship {
  if (line === self) return 'Huynh Đệ';
  if (GENERATES[line] === self) return 'Phụ Mẫu';
  if (GENERATES[self] === line) return 'Tử Tôn';
  if (CONTROLS[line] === self) return 'Quan Quỷ';
  return 'Thê Tài';
}

/** Vượng – Tướng – Hưu – Tù – Tử của hào so với hành nguyệt kiến. */
export function strengthOf(line: Element, month: Element): Strength {
  if (line === month) return 'Vượng';
  if (GENERATES[month] === line) return 'Tướng';
  if (GENERATES[line] === month) return 'Hưu';
  if (CONTROLS[line] === month) return 'Tù';
  return 'Tử';
}

// Bảng thần sát cố định theo ruleVersion; không trộn dị bản.
export const LOC_BY_DAY_STEM: Record<Stem, Branch> = {
  Giáp: 'Dần', Ất: 'Mão', Bính: 'Tỵ', Mậu: 'Tỵ', Đinh: 'Ngọ', Kỷ: 'Ngọ', Canh: 'Thân', Tân: 'Dậu', Nhâm: 'Hợi', Quý: 'Tý',
};
const TRINE: Record<Branch, 0 | 1 | 2 | 3> = {
  Thân: 0, Tý: 0, Thìn: 0, Dần: 1, Ngọ: 1, Tuất: 1, Tỵ: 2, Dậu: 2, Sửu: 2, Hợi: 3, Mão: 3, Mùi: 3,
};
const MA_BY_TRINE: readonly Branch[] = ['Dần', 'Thân', 'Hợi', 'Tỵ'];
const DAO_HOA_BY_TRINE: readonly Branch[] = ['Dậu', 'Mão', 'Ngọ', 'Tý'];
export const maOf = (dayBranch: Branch) => MA_BY_TRINE[TRINE[dayBranch]];
export const daoHoaOf = (dayBranch: Branch) => DAO_HOA_BY_TRINE[TRINE[dayBranch]];
export const QUY_NHAN_BY_DAY_STEM: Record<Stem, readonly [Branch, Branch]> = {
  Giáp: ['Sửu', 'Mùi'], Mậu: ['Sửu', 'Mùi'], Canh: ['Sửu', 'Mùi'], Ất: ['Tý', 'Thân'], Kỷ: ['Tý', 'Thân'],
  Bính: ['Hợi', 'Dậu'], Đinh: ['Hợi', 'Dậu'], Tân: ['Dần', 'Ngọ'], Nhâm: ['Mão', 'Tỵ'], Quý: ['Mão', 'Tỵ'],
};
const BEAST_START: Record<Stem, number> = { Giáp: 0, Ất: 0, Bính: 1, Đinh: 1, Mậu: 2, Kỷ: 3, Canh: 4, Tân: 4, Nhâm: 5, Quý: 5 };
export const beastsForDayStem = (stem: Stem): Beast[] => [0, 1, 2, 3, 4, 5].map((i) => BEASTS[(BEAST_START[stem] + i) % 6]);

export interface ShenSha { loc: Branch; ma: Branch; daoHoa: Branch; quyNhan: readonly [Branch, Branch] }
export function shenShaFor(dayStem: Stem, dayBranch: Branch): ShenSha {
  return { loc: LOC_BY_DAY_STEM[dayStem], ma: maOf(dayBranch), daoHoa: daoHoaOf(dayBranch), quyNhan: QUY_NHAN_BY_DAY_STEM[dayStem] };
}
export function marksFor(branch: Branch, s: ShenSha): ShenShaMark[] {
  const marks: ShenShaMark[] = [];
  if (branch === s.loc) marks.push('L');
  if (branch === s.ma) marks.push('M');
  if (s.quyNhan.includes(branch)) marks.push('Q');
  if (branch === s.daoHoa) marks.push('Đ');
  return marks;
}

export interface NaJiaLine { position: number; bit: Bit; stem: Stem; branch: Branch; element: Element }
/** Nạp Giáp sáu hào của một quẻ (từ dưới lên). */
export function naJiaOf(h: HexagramInfo): NaJiaLine[] {
  const pairs = [...NA_JIA[h.lower].inner, ...NA_JIA[h.upper].outer];
  return pairs.map(([stem, branch], i) => ({ position: i + 1, bit: h.lines[i], stem, branch, element: BRANCH_ELEMENT[branch] }));
}

export interface LineDetail extends NaJiaLine {
  kinship: Kinship;
  isVoid: boolean; // Tuần Không
  strength: Strength;
  marks: ShenShaMark[];
}
export interface HiddenSpirit { position: number; stem: Stem; branch: Branch; element: Element; kinship: Kinship; source: string }
export interface SixLineRow {
  position: number;
  isMoving: boolean;
  isShi: boolean; // hào Thế (quẻ chủ)
  isYing: boolean; // hào Ứng (quẻ chủ)
  isQuaiThan: boolean;
  main: LineDetail;
  hidden: HiddenSpirit | null;
  changed: LineDetail;
  beast: Beast;
}
export interface SixLinesResult {
  selfElement: Element; // hành họ quẻ chủ (chuẩn tính Lục Thân cho cả quẻ biến)
  rows: SixLineRow[]; // hào 1 → hào 6
  missingKinships: Kinship[];
  hiddenSpirits: HiddenSpirit[];
  quaiThan: { branch: Branch; present: boolean; positions: number[]; label: string };
  shenSha: ShenSha;
  voidBranches: [Branch, Branch];
}

/**
 * Phục thần: các Lục Thân vắng mặt trên quẻ chủ, lấy tại đúng vị trí hào của quẻ thuần họ quẻ chủ.
 * Một Lục Thân vắng mặt nằm ở nhiều hào của quẻ thuần thì trả đủ mọi vị trí.
 */
export function findHiddenSpirits(presentKinships: readonly Kinship[], palace: TrigramName): { missingKinships: Kinship[]; hiddenSpirits: HiddenSpirit[] } {
  const pure = pureHexagramOf(palace);
  const self = pure.palace.element;
  const present = new Set(presentKinships);
  const missingKinships = KINSHIPS.filter((k) => !present.has(k));
  const hiddenSpirits = naJiaOf(pure)
    .map((l) => ({ position: l.position, stem: l.stem, branch: l.branch, element: l.element, kinship: kinshipOf(l.element, self), source: pure.name }))
    .filter((l) => missingKinships.includes(l.kinship));
  return { missingKinships, hiddenSpirits };
}

export function buildSixLines(main: HexagramInfo, changed: HexagramInfo, movingLine: number, calendar: Pick<CalendarContext, 'day' | 'monthCommander' | 'voidBranches'>): SixLinesResult {
  const self = main.palace.element;
  const monthElement = calendar.monthCommander.element;
  const shenSha = shenShaFor(calendar.day.stem, calendar.day.branch);
  const voidSet = new Set<Branch>(calendar.voidBranches);
  const detail = (line: NaJiaLine): LineDetail => ({
    ...line, kinship: kinshipOf(line.element, self), isVoid: voidSet.has(line.branch),
    strength: strengthOf(line.element, monthElement), marks: marksFor(line.branch, shenSha),
  });
  const mainLines = naJiaOf(main).map(detail);
  const changedLines = naJiaOf(changed).map(detail);

  // Phục thần: Lục Thân vắng mặt trên quẻ chủ, lấy từ quẻ thuần của họ quẻ chủ (giữ đủ mọi vị trí trùng).
  const { missingKinships, hiddenSpirits } = findHiddenSpirits(mainLines.map((l) => l.kinship), main.palace.palace);

  // Quái thân: Thế dương khởi Tý, Thế âm khởi Ngọ tại hào 1, đếm thuận đến hào Thế.
  const shi = main.palace.shi;
  const start = main.lines[shi - 1] === 1 ? 0 : 6;
  const quaiBranch = BRANCHES[(start + shi - 1) % 12];
  const quaiPositions = mainLines.filter((l) => l.branch === quaiBranch).map((l) => l.position);
  const quaiThan = {
    branch: quaiBranch, present: quaiPositions.length > 0, positions: quaiPositions,
    label: quaiPositions.length ? `Quái thân: ${quaiBranch} (hào ${quaiPositions.join(', ')})` : `Quái thân: ${quaiBranch} (Bất hiện)`,
  };

  const beasts = beastsForDayStem(calendar.day.stem);
  const rows: SixLineRow[] = mainLines.map((m, i) => ({
    position: i + 1,
    isMoving: i + 1 === movingLine,
    isShi: i + 1 === shi,
    isYing: i + 1 === main.palace.ying,
    isQuaiThan: quaiPositions.includes(i + 1),
    main: m,
    hidden: hiddenSpirits.find((h) => h.position === i + 1) ?? null,
    changed: changedLines[i],
    beast: beasts[i],
  }));
  return { selfElement: self, rows, missingKinships, hiddenSpirits, quaiThan, shenSha, voidBranches: calendar.voidBranches };
}
