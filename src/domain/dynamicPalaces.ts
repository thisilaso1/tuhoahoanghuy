import { BRANCHES, Branch, NatalChart, Palace, PalaceName } from './types';
import { calculateTieuHanBranchIndex } from './annualLimits';
import { getYearCanChi } from './lunarCalendar';

export type LuuNienMethod = 'tieu_han' | 'thai_tue';

export interface FunctionalPalaceDefinition {
  offset: number;
  fullName: PalaceName;
  dvLabel: string;
  lnLabel: string;
  meaning: string;
}

/**
 * 12 cung chức năng chuẩn an theo thứ tự nghịch chiều kim đồng hồ
 * từ cung khởi đầu: index = (startIndex - offset + 12) % 12.
 */
export const FUNCTIONAL_PALACES: readonly FunctionalPalaceDefinition[] = [
  { offset: 0, fullName: 'Mệnh', dvLabel: 'ĐV.MỆNH', lnLabel: 'LN.MỆNH', meaning: 'Bản thân, tổng quan vận hạn' },
  { offset: 1, fullName: 'Huynh Đệ', dvLabel: 'ĐV.HUYNH', lnLabel: 'LN.HUYNH', meaning: 'Anh chị em, bạn bè thân thiết, đồng nghiệp ngang hàng' },
  { offset: 2, fullName: 'Phu Thê', dvLabel: 'ĐV.PHỐI', lnLabel: 'LN.PHỐI', meaning: 'Hôn nhân, tình cảm, đối tác làm ăn' },
  { offset: 3, fullName: 'Tử Tức', dvLabel: 'ĐV.TỬ', lnLabel: 'LN.TỬ', meaning: 'Con cái, hậu bối, học trò, dự án mới' },
  { offset: 4, fullName: 'Tài Bạch', dvLabel: 'ĐV.TÀI', lnLabel: 'LN.TÀI', meaning: 'Tiền bạc, dòng tiền, thu chi, đầu tư' },
  { offset: 5, fullName: 'Tật Ách', dvLabel: 'ĐV.TẬT', lnLabel: 'LN.TẬT', meaning: 'Sức khỏe, tai nạn, thị phi, tâm lý' },
  { offset: 6, fullName: 'Thiên Di', dvLabel: 'ĐV.DI', lnLabel: 'LN.DI', meaning: 'Xuất hành, di chuyển, môi trường bên ngoài' },
  { offset: 7, fullName: 'Nô Bộc', dvLabel: 'ĐV.NÔ', lnLabel: 'LN.NÔ', meaning: 'Bạn bè xã giao, cấp dưới, nhân sự, khách hàng' },
  { offset: 8, fullName: 'Quan Lộc', dvLabel: 'ĐV.QUAN', lnLabel: 'LN.QUAN', meaning: 'Công việc, sự nghiệp, học hành, chức vụ' },
  { offset: 9, fullName: 'Điền Trạch', dvLabel: 'ĐV.ĐIỀN', lnLabel: 'LN.ĐIỀN', meaning: 'Nhà cửa, đất đai, tài sản cố định, nơi ở' },
  { offset: 10, fullName: 'Phúc Đức', dvLabel: 'ĐV.PHÚC', lnLabel: 'LN.PHÚC', meaning: 'Tinh thần, họ hàng, phúc phần, may mắn' },
  { offset: 11, fullName: 'Phụ Mẫu', dvLabel: 'ĐV.PHỤ', lnLabel: 'LN.PHỤ', meaning: 'Cha mẹ, cấp trên, giấy tờ, pháp lý' },
] as const;

export const TRANG_SINH_STAGE_NAMES = new Set([
  'Tràng Sinh', 'Mộc Dục', 'Quan Đới', 'Lâm Quan', 'Đế Vượng', 'Suy',
  'Bệnh', 'Tử', 'Mộ', 'Tuyệt', 'Thai', 'Dưỡng',
]);

export interface CungLaSo {
  chiIndex: number;
  tenChi: Branch;
  cungGoc: PalaceName;
  daiVanSo: number;
  vongTruongSinh: string;
  dvChucNang: string | null;
  lnChucNang: string | null;
  isDvMenh: boolean;
  isLnMenh: boolean;
  dvFullName: PalaceName | null;
  lnFullName: PalaceName | null;
  dvMeaning: string | null;
  lnMeaning: string | null;
  dvRange: { startAge: number; endAge: number } | null;
}

const mod12 = (value: number) => ((value % 12) + 12) % 12;

export function getPalaceVongTruongSinh(palace: Pick<Palace, 'minorStars' | 'vongTruongSinh'>): string {
  if (palace.vongTruongSinh) return palace.vongTruongSinh;
  return palace.minorStars.find((star) => TRANG_SINH_STAGE_NAMES.has(star.name))?.name ?? '';
}

/**
 * Tìm vị trí ĐV.MỆNH theo tuổi âm lịch (tuổi mụ = targetYear - birthLunarYear + 1).
 * Nếu tuổi xem nhỏ hơn cục số (tuổi tiểu nhi, chưa vào Đại Vận đầu tiên) trả về null.
 */
export function findDaiVanMenhIndex(
  palaces: readonly Pick<Palace, 'index' | 'decade'>[],
  tuoiXem: number,
  cucNumber: number,
): number | null {
  if (!Number.isInteger(tuoiXem) || tuoiXem < cucNumber) return null;
  const matched = palaces.find(
    (palace) => palace.decade.startAge <= tuoiXem && tuoiXem <= palace.decade.endAge,
  );
  return matched ? matched.index : null;
}

/**
 * Tìm vị trí LN.MỆNH theo 1 trong 2 phương pháp:
 * - 'tieu_han': An theo Tiểu Hạn (Tam hợp tuổi sinh; Nam thuận, Nữ nghịch).
 * - 'thai_tue': An trực tiếp tại cung có Địa Chi trùng Địa Chi năm xem hạn.
 */
export function findLuuNienMenhIndex(
  chart: Pick<NatalChart, 'gender' | 'lunarDate' | 'birthCanChi'>,
  targetYear: number,
  method: LuuNienMethod = 'tieu_han',
): number | null {
  if (!Number.isInteger(targetYear)) return null;
  if (method === 'thai_tue') {
    return BRANCHES.indexOf(getYearCanChi(targetYear).branch);
  }
  const tuoiXem = targetYear - chart.lunarDate.year + 1;
  if (tuoiXem < 1) return null;
  return calculateTieuHanBranchIndex(
    chart.birthCanChi.year.branch,
    chart.lunarDate.year,
    targetYear,
    chart.gender,
  );
}

/**
 * Tính đầy đủ 12 cung chức năng Đại Vận (ĐV.*) và Lưu Niên (LN.*) cho năm xem hạn.
 */
export function calculateDynamicPalaces(
  chart: Pick<NatalChart, 'gender' | 'lunarDate' | 'birthCanChi' | 'cuc' | 'palaces' | 'forecastYear'>,
  targetYear = chart.forecastYear,
  luuNienMethod: LuuNienMethod = 'tieu_han',
): CungLaSo[] {
  const tuoiXem = targetYear - chart.lunarDate.year + 1;
  const dvMenhIndex = findDaiVanMenhIndex(chart.palaces, tuoiXem, chart.cuc.number);
  const lnMenhIndex = findLuuNienMenhIndex(chart, targetYear, luuNienMethod);
  const dvMenhPalace = dvMenhIndex === null
    ? null
    : chart.palaces.find((palace) => palace.index === dvMenhIndex) ?? null;

  return chart.palaces.map((palace) => {
    const dvDef = dvMenhIndex === null
      ? null
      : FUNCTIONAL_PALACES[mod12(dvMenhIndex - palace.index)];
    const lnDef = lnMenhIndex === null
      ? null
      : FUNCTIONAL_PALACES[mod12(lnMenhIndex - palace.index)];

    return {
      chiIndex: palace.index,
      tenChi: palace.branch,
      cungGoc: palace.name,
      daiVanSo: palace.decade.startAge,
      vongTruongSinh: getPalaceVongTruongSinh(palace),
      dvChucNang: dvDef?.dvLabel ?? null,
      lnChucNang: lnDef?.lnLabel ?? null,
      isDvMenh: dvDef !== null && dvDef.offset === 0,
      isLnMenh: lnDef !== null && lnDef.offset === 0,
      dvFullName: dvDef?.fullName ?? null,
      lnFullName: lnDef?.fullName ?? null,
      dvMeaning: dvDef?.meaning ?? null,
      lnMeaning: lnDef?.meaning ?? null,
      dvRange: dvMenhPalace ? dvMenhPalace.decade : null,
    };
  });
}

/**
 * Gắn trực tiếp các trường vongTruongSinh, dvChucNang, lnChucNang, isDvMenh, isLnMenh lên mảng 12 Palace.
 */
export function attachDynamicPalaceFields(
  chart: Pick<NatalChart, 'gender' | 'lunarDate' | 'birthCanChi' | 'cuc' | 'palaces' | 'forecastYear'>,
  targetYear = chart.forecastYear,
  luuNienMethod: LuuNienMethod = 'tieu_han',
): Palace[] {
  const dynamicByIndex = new Map(
    calculateDynamicPalaces(chart, targetYear, luuNienMethod).map((item) => [item.chiIndex, item]),
  );

  return chart.palaces.map((palace) => {
    const dyn = dynamicByIndex.get(palace.index);
    if (!dyn) return palace;
    return {
      ...palace,
      vongTruongSinh: dyn.vongTruongSinh,
      dvChucNang: dyn.dvChucNang,
      lnChucNang: dyn.lnChucNang,
      isDvMenh: dyn.isDvMenh,
      isLnMenh: dyn.isLnMenh,
    };
  });
}
