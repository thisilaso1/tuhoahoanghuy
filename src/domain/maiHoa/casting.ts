// CastingService: Mai Hoa lập quẻ bằng chuỗi số (chia đôi), quẻ chủ / hỗ / biến và hào động.
import { type Bit, type HexagramInfo, type SixLines, hexagramByLines, hexagramByTrigrams, trigramByNumber } from './hexagramCatalog';

export const METHOD_CODE = 'MAI_HOA_6_NUMBERS' as const;
export const METHOD_LABEL = 'Mai Hoa – 6 số';

/** r = x % n; trả n khi r == 0 (dùng cho x >= 0). */
export function modPositive(x: number, n: number): number {
  const r = ((x % n) + n) % n;
  return r === 0 ? n : r;
}

export interface CastingResult {
  digits: number[];
  sumUpper: number; // S1
  sumLower: number; // S2
  sum: number; // S
  upperNumber: number; // thượng quái (số Tiên Thiên)
  lowerNumber: number; // hạ quái
  movingLine: number; // 1..6
  main: HexagramInfo;
  mutual: HexagramInfo;
  changed: HexagramInfo;
}

const isDigit = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 9;

/** Chia đôi chuỗi chữ số: nửa đầu lập Thượng quái, nửa sau lập Hạ quái (dùng chung cho mọi độ dài chẵn). */
export function castFromDigitHalves(digits: readonly number[]): CastingResult {
  if (digits.length < 2 || digits.length % 2 !== 0 || !digits.every(isDigit)) {
    throw new RangeError('Chuỗi số phải có số chữ số chẵn, mỗi chữ số từ 0 đến 9.');
  }
  const half = digits.length / 2;
  const sumUpper = digits.slice(0, half).reduce((a, b) => a + b, 0);
  const sumLower = digits.slice(half).reduce((a, b) => a + b, 0);
  const sum = sumUpper + sumLower;
  const upperNumber = modPositive(sumUpper, 8);
  const lowerNumber = modPositive(sumLower, 8);
  const movingLine = modPositive(sum, 6);
  const main = hexagramByTrigrams(trigramByNumber(upperNumber).name, trigramByNumber(lowerNumber).name);
  const h = main.lines;
  const mutual = hexagramByLines([h[1], h[2], h[3], h[2], h[3], h[4]]);
  const changedLines = h.slice() as SixLines;
  changedLines[movingLine - 1] = (1 - changedLines[movingLine - 1]) as Bit;
  const changed = hexagramByLines(changedLines);
  return { digits: [...digits], sumUpper, sumLower, sum, upperNumber, lowerNumber, movingLine, main, mutual, changed };
}

/** Phương pháp `MAI_HOA_6_NUMBERS`: đúng sáu chữ số đơn lẻ 0..9, 3 số đầu Thượng quái, 3 số sau Hạ quái. */
export function castMaiHoa6(numbers: readonly number[]): CastingResult {
  const error = validateSixDigits(numbers);
  if (error) throw new RangeError(error);
  return castFromDigitHalves(numbers);
}

export function validateSixDigits(numbers: unknown): string | null {
  if (!Array.isArray(numbers) || numbers.length !== 6) return 'Cần nhập đủ 6 số, mỗi ô một chữ số.';
  for (let i = 0; i < 6; i++) {
    if (!isDigit(numbers[i])) return `Ô số ${i + 1} phải là một chữ số từ 0 đến 9.`;
  }
  return null;
}

/** Ô nhập (chuỗi) → chữ số; trả lỗi khi trống, nhiều chữ số, âm hoặc không phải số. */
export function parseDigitBoxes(boxes: readonly string[]): { numbers: number[] } | { error: string } {
  if (boxes.length !== 6) return { error: 'Cần nhập đủ 6 số, mỗi ô một chữ số.' };
  const numbers: number[] = [];
  for (let i = 0; i < 6; i++) {
    const raw = boxes[i].trim();
    if (raw === '') return { error: `Ô số ${i + 1} còn trống.` };
    if (!/^\d$/.test(raw)) return { error: `Ô số ${i + 1} phải là một chữ số từ 0 đến 9 (không nhận số âm, số > 9 hay ký tự khác).` };
    numbers.push(Number(raw));
  }
  return { numbers };
}

/** Dán chuỗi 6 chữ số: bỏ khoảng trắng và dấu phân cách , ; . - /, giữ nguyên số 0 ở đầu. */
export function splitPastedDigits(text: string): { boxes: string[] } | { error: string } {
  const compact = text.replace(/[\s,;.\-/]+/g, '');
  if (!/^\d+$/.test(compact)) return { error: 'Chuỗi dán chỉ được chứa chữ số.' };
  if (compact.length !== 6) return { error: `Chuỗi dán phải có đúng 6 chữ số (nhận được ${compact.length}).` };
  return { boxes: compact.split('') };
}
