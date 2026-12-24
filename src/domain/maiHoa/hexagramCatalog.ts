// HexagramCatalog: Bát Quái Tiên Thiên, 64 quẻ (số thứ tự Văn Vương) và bảng Bát Cung sinh tự động.
// Mọi mảng hào trong engine sắp từ dưới lên (hào 1 → hào 6); 1 = dương, 0 = âm.

export type Element = 'Kim' | 'Mộc' | 'Thủy' | 'Hỏa' | 'Thổ';
export type TrigramName = 'Càn' | 'Đoài' | 'Ly' | 'Chấn' | 'Tốn' | 'Khảm' | 'Cấn' | 'Khôn';
export type Bit = 0 | 1;
export type SixLines = [Bit, Bit, Bit, Bit, Bit, Bit];

export interface Trigram {
  number: number; // số Tiên Thiên 1..8
  name: TrigramName;
  image: string; // tượng
  element: Element;
  lines: [Bit, Bit, Bit]; // từ dưới lên
}

export const TRIGRAMS: readonly Trigram[] = [
  { number: 1, name: 'Càn', image: 'Thiên', element: 'Kim', lines: [1, 1, 1] },
  { number: 2, name: 'Đoài', image: 'Trạch', element: 'Kim', lines: [1, 1, 0] },
  { number: 3, name: 'Ly', image: 'Hỏa', element: 'Hỏa', lines: [1, 0, 1] },
  { number: 4, name: 'Chấn', image: 'Lôi', element: 'Mộc', lines: [1, 0, 0] },
  { number: 5, name: 'Tốn', image: 'Phong', element: 'Mộc', lines: [0, 1, 1] },
  { number: 6, name: 'Khảm', image: 'Thủy', element: 'Thủy', lines: [0, 1, 0] },
  { number: 7, name: 'Cấn', image: 'Sơn', element: 'Thổ', lines: [0, 0, 1] },
  { number: 8, name: 'Khôn', image: 'Địa', element: 'Thổ', lines: [0, 0, 0] },
];

export const trigramByNumber = (n: number): Trigram => {
  const t = TRIGRAMS[n - 1];
  if (!t) throw new RangeError(`Số quái phải từ 1 đến 8: ${n}`);
  return t;
};
export const trigramByName = (name: TrigramName): Trigram => TRIGRAMS.find((t) => t.name === name)!;
const trigramKey = (lines: readonly number[]) => lines.join('');
const TRIGRAM_BY_LINES = new Map(TRIGRAMS.map((t) => [trigramKey(t.lines), t]));
export function trigramByLines(lines: readonly number[]): Trigram {
  const t = TRIGRAM_BY_LINES.get(trigramKey(lines));
  if (!t) throw new RangeError('Ba hào không hợp lệ.');
  return t;
}

/** King Wen number by [upper][lower] in the order Càn, Đoài, Ly, Chấn, Tốn, Khảm, Cấn, Khôn. */
const KING_WEN: Record<TrigramName, Record<TrigramName, number>> = {
  Càn: { Càn: 1, Đoài: 10, Ly: 13, Chấn: 25, Tốn: 44, Khảm: 6, Cấn: 33, Khôn: 12 },
  Đoài: { Càn: 43, Đoài: 58, Ly: 49, Chấn: 17, Tốn: 28, Khảm: 47, Cấn: 31, Khôn: 45 },
  Ly: { Càn: 14, Đoài: 38, Ly: 30, Chấn: 21, Tốn: 50, Khảm: 64, Cấn: 56, Khôn: 35 },
  Chấn: { Càn: 34, Đoài: 54, Ly: 55, Chấn: 51, Tốn: 32, Khảm: 40, Cấn: 62, Khôn: 16 },
  Tốn: { Càn: 9, Đoài: 61, Ly: 37, Chấn: 42, Tốn: 57, Khảm: 59, Cấn: 53, Khôn: 20 },
  Khảm: { Càn: 5, Đoài: 60, Ly: 63, Chấn: 3, Tốn: 48, Khảm: 29, Cấn: 39, Khôn: 8 },
  Cấn: { Càn: 26, Đoài: 41, Ly: 22, Chấn: 27, Tốn: 18, Khảm: 4, Cấn: 52, Khôn: 23 },
  Khôn: { Càn: 11, Đoài: 19, Ly: 36, Chấn: 24, Tốn: 46, Khảm: 7, Cấn: 15, Khôn: 2 },
};

/** Tên quẻ theo số Văn Vương (index = số - 1). */
const NAMES: readonly string[] = [
  'Thuần Càn', 'Thuần Khôn', 'Thủy Lôi Truân', 'Sơn Thủy Mông', 'Thủy Thiên Nhu', 'Thiên Thủy Tụng', 'Địa Thủy Sư', 'Thủy Địa Tỷ',
  'Phong Thiên Tiểu Súc', 'Thiên Trạch Lý', 'Địa Thiên Thái', 'Thiên Địa Bĩ', 'Thiên Hỏa Đồng Nhân', 'Hỏa Thiên Đại Hữu', 'Địa Sơn Khiêm', 'Lôi Địa Dự',
  'Trạch Lôi Tùy', 'Sơn Phong Cổ', 'Địa Trạch Lâm', 'Phong Địa Quan', 'Hỏa Lôi Phệ Hạp', 'Sơn Hỏa Bí', 'Sơn Địa Bác', 'Địa Lôi Phục',
  'Thiên Lôi Vô Vọng', 'Sơn Thiên Đại Súc', 'Sơn Lôi Di', 'Trạch Phong Đại Quá', 'Thuần Khảm', 'Thuần Ly', 'Trạch Sơn Hàm', 'Lôi Phong Hằng',
  'Thiên Sơn Độn', 'Lôi Thiên Đại Tráng', 'Hỏa Địa Tấn', 'Địa Hỏa Minh Di', 'Phong Hỏa Gia Nhân', 'Hỏa Trạch Khuê', 'Thủy Sơn Kiển', 'Lôi Thủy Giải',
  'Sơn Trạch Tổn', 'Phong Lôi Ích', 'Trạch Thiên Quải', 'Thiên Phong Cấu', 'Trạch Địa Tụy', 'Địa Phong Thăng', 'Trạch Thủy Khốn', 'Thủy Phong Tỉnh',
  'Trạch Hỏa Cách', 'Hỏa Phong Đỉnh', 'Thuần Chấn', 'Thuần Cấn', 'Phong Sơn Tiệm', 'Lôi Trạch Quy Muội', 'Lôi Hỏa Phong', 'Hỏa Sơn Lữ',
  'Thuần Tốn', 'Thuần Đoài', 'Phong Thủy Hoán', 'Thủy Trạch Tiết', 'Phong Trạch Trung Phu', 'Lôi Sơn Tiểu Quá', 'Thủy Hỏa Ký Tế', 'Hỏa Thủy Vị Tế',
];

export type PalaceStage = 'Bản cung' | 'Nhất thế' | 'Nhị thế' | 'Tam thế' | 'Tứ thế' | 'Ngũ thế' | 'Du hồn' | 'Quy hồn';

/** Phép biến (vị trí hào đảo so với quẻ thuần cung) và hào Thế của 8 quẻ trong một cung. */
export const PALACE_STAGES: readonly { stage: PalaceStage; flips: readonly number[]; shi: number }[] = [
  { stage: 'Bản cung', flips: [], shi: 6 },
  { stage: 'Nhất thế', flips: [1], shi: 1 },
  { stage: 'Nhị thế', flips: [1, 2], shi: 2 },
  { stage: 'Tam thế', flips: [1, 2, 3], shi: 3 },
  { stage: 'Tứ thế', flips: [1, 2, 3, 4], shi: 4 },
  { stage: 'Ngũ thế', flips: [1, 2, 3, 4, 5], shi: 5 },
  { stage: 'Du hồn', flips: [1, 2, 3, 5], shi: 4 },
  { stage: 'Quy hồn', flips: [5], shi: 3 },
];

export interface PalaceInfo {
  palace: TrigramName; // họ quẻ
  element: Element; // ngũ hành họ quẻ
  stage: PalaceStage;
  shi: number; // hào Thế
  ying: number; // hào Ứng
}

export interface HexagramInfo {
  number: number; // số Văn Vương
  name: string; // tên đầy đủ
  shortName: string; // tên rút gọn, ví dụ Tổn
  upper: TrigramName;
  lower: TrigramName;
  lines: SixLines; // từ dưới lên
  palace: PalaceInfo;
}

export const yingOf = (shi: number) => (shi <= 3 ? shi + 3 : shi - 3);
const linesKey = (lines: readonly number[]) => lines.join('');

function buildCatalog() {
  const palaceByLines = new Map<string, PalaceInfo>();
  for (const palaceTrigram of TRIGRAMS) {
    const pure = [...palaceTrigram.lines, ...palaceTrigram.lines] as Bit[];
    for (const { stage, flips, shi } of PALACE_STAGES) {
      const lines = pure.slice();
      for (const position of flips) lines[position - 1] = (1 - lines[position - 1]) as Bit;
      palaceByLines.set(linesKey(lines), { palace: palaceTrigram.name, element: palaceTrigram.element, stage, shi, ying: yingOf(shi) });
    }
  }
  const hexagrams: HexagramInfo[] = [];
  for (const upper of TRIGRAMS) {
    for (const lower of TRIGRAMS) {
      const number = KING_WEN[upper.name][lower.name];
      const lines = [...lower.lines, ...upper.lines] as SixLines;
      const name = NAMES[number - 1];
      const palace = palaceByLines.get(linesKey(lines));
      if (!palace) throw new Error(`Thiếu Bát Cung cho quẻ ${name}`);
      const shortName = upper.name === lower.name ? upper.name : name.split(' ').slice(2).join(' ');
      hexagrams.push({ number, name, shortName, upper: upper.name, lower: lower.name, lines, palace });
    }
  }
  hexagrams.sort((a, b) => a.number - b.number);
  return { hexagrams, palaceByLines };
}

const CATALOG = buildCatalog();
export const HEXAGRAMS: readonly HexagramInfo[] = CATALOG.hexagrams;
/** Số mẫu hào sinh ra từ bảng Bát Cung (phải đủ 64 mẫu duy nhất). */
export const PALACE_TABLE_SIZE = CATALOG.palaceByLines.size;
const BY_LINES = new Map(HEXAGRAMS.map((h) => [linesKey(h.lines), h]));

export function hexagramByNumber(number: number): HexagramInfo {
  const h = HEXAGRAMS[number - 1];
  if (!h || h.number !== number) throw new RangeError(`Không có quẻ số ${number}`);
  return h;
}
export function hexagramByTrigrams(upper: TrigramName, lower: TrigramName): HexagramInfo {
  return hexagramByNumber(KING_WEN[upper][lower]);
}
export function hexagramByLines(lines: readonly number[]): HexagramInfo {
  const h = BY_LINES.get(linesKey(lines));
  if (!h || lines.length !== 6) throw new RangeError('Sáu hào không hợp lệ.');
  return h;
}
export const pureHexagramOf = (palace: TrigramName) => hexagramByTrigrams(palace, palace);
