import { describe, expect, it } from 'vitest';
import { calculateAnnualLimitState } from './annualLimits';
import { calculateDailyLimits, collectLayeredTransformations, countByPalace, describeCombination } from './dailyLimits';
import { getMonthCanChi, getYearCanChi, lunarToSolar, solarToLunar } from './lunarCalendar';
import { getAnnualTransformations, getBirthYearTransformations, getTransformationsForStem } from './tuHoaEngine';
import { generateNatalChart } from './tuViEngine';

describe('Nhật hạn Khâm Thiên Tứ Hóa', () => {
  const chart = generateNatalChart({
    name: 'Canh Thìn', date: '2000-09-25', time: '10:20', gender: 'Nam', calendar: 'solar', forecastYear: 2026,
  });

  it('gộp đúng bốn lớp Tứ Hóa từ engine hiện có', () => {
    const { layers, lunarAge, decadePalaceIndex } = collectLayeredTransformations(chart, 2026, 3);
    expect(lunarAge).toBe(27);
    const decade = chart.palaces.find((palace) => palace.index === decadePalaceIndex)!;
    expect(decade.decade.startAge <= 27 && 27 <= decade.decade.endAge).toBe(true);
    const byLayer = (layer: string) => layers.filter((item) => item.layer === layer).map(({ type, star, palaceIndex }) => [type, star, palaceIndex]);
    const plain = (items: { type: string; star: string; palaceIndex: number }[]) => items.map(({ type, star, palaceIndex }) => [type, star, palaceIndex]);
    expect(byLayer('NGUYEN_CUC')).toEqual(plain(getBirthYearTransformations(chart, 'kham_thien')));
    expect(byLayer('DAI_HAN')).toEqual(plain(getTransformationsForStem(chart, decade.stem, 'kham_thien')));
    expect(byLayer('LUU_NIEN')).toEqual(plain(getAnnualTransformations(chart, 2026, 'kham_thien')));
    // Nguyệt hạn: can của cung Nguyệt hạn tháng 3, không phải can tháng.
    const monthPalace = chart.palaces.find((p) => p.index === calculateAnnualLimitState(chart, 2026, 3).monthlyLimits[2].branchIndex)!;
    expect(byLayer('NGUYET_HAN')).toEqual(plain(getTransformationsForStem(chart, monthPalace.stem, 'kham_thien')));
    const counts = countByPalace(layers);
    const total = Object.values(counts).reduce((sum, c) => sum + c.Lộc + c.Quyền + c.Khoa + c.Kỵ, 0);
    expect(total).toBe(16);
  });

  it('mùng 1 ở cung khởi Nguyệt hạn, mỗi ngày tiến một cung thuận và tuần hoàn 12 cung', () => {
    for (const month of [1, 6, 12]) {
      const result = calculateDailyLimits(chart, 2026, month);
      const start = calculateAnnualLimitState(chart, 2026, month).monthlyLimits[month - 1].branchIndex;
      expect(result.monthStartBranchIndex).toBe(start);
      expect([29, 30]).toContain(result.rows.length);
      result.rows.forEach((row, offset) => {
        expect(row.lunarDay).toBe(offset + 1);
        expect(row.branchIndex).toBe((start + offset) % 12);
        expect(row.palaceName).toBe(chart.palaces.find((palace) => palace.index === row.branchIndex)!.name);
      });
      expect(result.rows[12].branchIndex).toBe(result.rows[0].branchIndex);
    }
  });

  it('đổi ngày âm sang ngày dương đúng lịch và đếm hóa tượng tại cung Nhật hạn', () => {
    const result = calculateDailyLimits(chart, 2026, 1);
    const tet = lunarToSolar(1, 1, 2026);
    expect(result.rows[0].solarDate).toBe(`${tet.year}-${String(tet.month).padStart(2, '0')}-${String(tet.day).padStart(2, '0')}`);
    for (const row of result.rows) {
      const [y, m, d] = row.solarDate.split('-').map(Number);
      expect(solarToLunar(d, m, y)).toMatchObject({ lDay: row.lunarDay, lMonth: 1, lYear: 2026, isLeap: false });
      const here = result.layers.filter((item) => item.palaceIndex === row.branchIndex);
      expect(row.transformations).toEqual(here);
      expect(row.counts.Lộc).toBe(here.filter((item) => item.type === 'Lộc').length);
      expect(row.counts.Kỵ).toBe(here.filter((item) => item.type === 'Kỵ').length);
      expect(row.total).toBe(here.length);
    }
  });

  it('chỉ gọi tên tổ hợp, không gán trọng số', () => {
    expect(describeCombination({ Lộc: 2, Quyền: 0, Khoa: 0, Kỵ: 1 })).toEqual(['Song Lộc', 'Lộc Kỵ đồng cung']);
    expect(describeCombination({ Lộc: 1, Quyền: 1, Khoa: 1, Kỵ: 0 })).toEqual(['Tam hóa cát hội']);
    expect(describeCombination({ Lộc: 0, Quyền: 0, Khoa: 0, Kỵ: 0 })).toEqual([]);
    expect(() => calculateDailyLimits(chart, 2026, 13)).toThrow(RangeError);
  });
});
