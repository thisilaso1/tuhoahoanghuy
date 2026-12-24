// Kinh Dịch – Gieo quẻ Mai Hoa: engine thuần, xác định (deterministic). Cùng đầu vào + RULE_VERSION → cùng kết quả.
// FE là nguồn chuẩn; BE dùng bản bundle sinh bởi tuvihoanghuybe/scripts/sync-mai-hoa-engine.mjs.
import { lunarToSolar } from '../lunarCalendar';
import { castMaiHoa6, METHOD_CODE, METHOD_LABEL, validateSixDigits } from './casting';
import { buildCalendarContext, nowLocal, parseLocalDateTime, type CalendarContext } from './calendarContext';
import type { HexagramInfo } from './hexagramCatalog';
import { buildSixLines, type SixLinesResult } from './sixLines';

export * from './casting';
export * from './hexagramCatalog';
export * from './calendarContext';
export * from './sixLines';
export * from './solarTerms';

export const RULE_VERSION = 'MAI_HOA_LUC_HAO_V1_2026_12';
/** Quy ước đã chốt của RULE_VERSION hiện tại (hiển thị cùng kết quả). */
export const RULE_NOTES: readonly string[] = [
  'Mai Hoa 6 số: 3 số đầu lập Thượng quái, 3 số sau lập Hạ quái, tổng chia 6 lấy hào động (dư 0 quy về 8 và 6).',
  'Múi giờ Asia/Ho_Chi_Minh (UTC+7); ngày Can Chi đổi lúc 00:00; giờ Tý 23:00–00:59, giờ Tý muộn lấy Can giờ theo ngày kế tiếp.',
  'Nguyệt kiến và năm Lục Hào theo tiết khí (đổi năm tại Lập Xuân); ngày âm lịch hiển thị riêng.',
  'Lục Thân quẻ biến tính theo hành họ quẻ chủ; Phục thần lấy từ quẻ thuần họ quẻ chủ, giữ đủ mọi vị trí trùng.',
  'Thần sát theo Can/Chi ngày xem: Lộc, Dịch Mã, Đào Hoa (tam hợp chi ngày), Thiên Ất Quý Nhân.',
];

export type BirthCalendarType = 'solar' | 'lunar';

export interface MaiHoaProfile {
  personName: string;
  birthDate: string; // YYYY-MM-DD theo birthCalendarType ('' khi bỏ trống)
  birthCalendarType: BirthCalendarType;
  birthIsLeapMonth: boolean;
  question: string;
}

export interface MaiHoaInput extends Partial<MaiHoaProfile> {
  numbers: number[];
  castingLocalDateTime: string; // YYYY-MM-DDTHH:mm:ss giờ Việt Nam
}

export interface HexagramSummary {
  number: number;
  name: string;
  shortName: string;
  upper: string;
  lower: string;
  lines: number[];
  palace: HexagramInfo['palace'];
}

export interface MaiHoaCalculation {
  ruleVersion: typeof RULE_VERSION;
  methodCode: typeof METHOD_CODE;
  methodLabel: string;
  inputNumbers: number[];
  sums: { upper: number; lower: number; total: number };
  upperNumber: number;
  lowerNumber: number;
  movingLine: number;
  main: HexagramSummary;
  mutual: HexagramSummary;
  changed: HexagramSummary;
  calendar: CalendarContext;
  sixLines: SixLinesResult;
}

const summary = (h: HexagramInfo): HexagramSummary => ({
  number: h.number, name: h.name, shortName: h.shortName, upper: h.upper, lower: h.lower, lines: [...h.lines], palace: { ...h.palace },
});

/** Tính toàn bộ quẻ chủ/hỗ/biến, lịch pháp và Lục Hào. Hồ sơ (tên, ngày sinh, câu hỏi) không tham gia phép tính. */
export function calculateMaiHoa(input: Pick<MaiHoaInput, 'numbers' | 'castingLocalDateTime'>): MaiHoaCalculation {
  const cast = castMaiHoa6(input.numbers);
  const calendar = buildCalendarContext(input.castingLocalDateTime);
  return {
    ruleVersion: RULE_VERSION,
    methodCode: METHOD_CODE,
    methodLabel: METHOD_LABEL,
    inputNumbers: cast.digits,
    sums: { upper: cast.sumUpper, lower: cast.sumLower, total: cast.sum },
    upperNumber: cast.upperNumber,
    lowerNumber: cast.lowerNumber,
    movingLine: cast.movingLine,
    main: summary(cast.main),
    mutual: summary(cast.mutual),
    changed: summary(cast.changed),
    calendar,
    sixLines: buildSixLines(cast.main, cast.changed, cast.movingLine, calendar),
  };
}

const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Kiểm tra ngày sinh (dương lịch, hoặc âm lịch kèm tháng nhuận); không được sau ngày xem. */
export function validateBirthDate(birthDate: string, type: BirthCalendarType, isLeapMonth: boolean, castingLocalDateTime?: string): string | null {
  if (!birthDate) return null;
  if (!isIsoDate(birthDate)) return 'Ngày sinh phải có dạng YYYY-MM-DD.';
  const [year, month, day] = birthDate.split('-').map(Number);
  let solar = birthDate;
  if (type === 'lunar') {
    if (year < 1800 || year > 2199) return 'Năm sinh âm lịch phải từ 1800 đến 2199.';
    try {
      const s = lunarToSolar(day, month, year, isLeapMonth);
      solar = `${String(s.year).padStart(4, '0')}-${String(s.month).padStart(2, '0')}-${String(s.day).padStart(2, '0')}`;
    } catch (error) {
      return error instanceof Error ? `Ngày sinh âm lịch không hợp lệ: ${error.message}` : 'Ngày sinh âm lịch không hợp lệ.';
    }
  } else {
    if (isLeapMonth) return 'Tháng nhuận chỉ dùng cho ngày sinh âm lịch.';
    if (!parseLocalDateTime(`${birthDate}T00:00:00`)) return 'Ngày sinh không hợp lệ.';
  }
  const limit = castingLocalDateTime && parseLocalDateTime(castingLocalDateTime) ? castingLocalDateTime.slice(0, 10) : undefined;
  if (limit && solar > limit) return 'Ngày sinh không được sau ngày xem.';
  return null;
}

export const PROFILE_LIMITS = { personName: 120, question: 2000 } as const;

/** Kiểm tra toàn bộ đầu vào; trả danh sách lỗi (rỗng khi hợp lệ). */
export function validateMaiHoaInput(input: Partial<MaiHoaInput>): string[] {
  const errors: string[] = [];
  const digits = validateSixDigits(input.numbers);
  if (digits) errors.push(digits);
  if (!parseLocalDateTime(input.castingLocalDateTime)) errors.push('Ngày giờ lập quẻ không hợp lệ.');
  if (input.personName !== undefined && (typeof input.personName !== 'string' || input.personName.length > PROFILE_LIMITS.personName)) {
    errors.push(`Họ tên tối đa ${PROFILE_LIMITS.personName} ký tự.`);
  }
  if (input.question !== undefined && (typeof input.question !== 'string' || input.question.length > PROFILE_LIMITS.question)) {
    errors.push(`Việc cần xem tối đa ${PROFILE_LIMITS.question} ký tự.`);
  }
  const type = input.birthCalendarType ?? 'solar';
  if (type !== 'solar' && type !== 'lunar') errors.push('Loại lịch ngày sinh không hợp lệ.');
  else if (input.birthDate !== undefined) {
    if (typeof input.birthDate !== 'string') errors.push('Ngày sinh không hợp lệ.');
    else {
      const birth = validateBirthDate(input.birthDate, type, input.birthIsLeapMonth === true, input.castingLocalDateTime);
      if (birth) errors.push(birth);
    }
  }
  return errors;
}

/** Giá trị mặc định cho ô ngày/giờ xem: thời điểm hiện tại theo giờ Việt Nam. */
export function defaultCastingDateTime(nowMs = Date.now()) {
  const t = nowLocal(nowMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: `${t.year}-${pad(t.month)}-${pad(t.day)}`, time: `${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}` };
}
