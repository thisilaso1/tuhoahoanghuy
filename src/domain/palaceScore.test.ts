import { describe, expect, it } from 'vitest';
import { addSelfTransformations, detectSelfTransformations, relabel, summarizeScore, variableName, type ScoreComponent } from './palaceScore';
import { calculateAllFlyingTransformations } from './tuHoaEngine';
import { generateNatalChart } from './tuViEngine';

const manual = (name: string, value: number, sign: 1 | -1 = 1, weight = 1): ScoreComponent =>
  ({ key: '', name, note: '', value, sign, weight, source: 'manual' });

describe('Bảng tổng hợp điểm Phi Hóa theo cung', () => {
  const chart = generateNatalChart({ name: 'Canh Thìn', date: '2000-09-25', time: '10:20', gender: 'Nam', calendar: 'solar', forecastYear: 2026 });
  const edges = calculateAllFlyingTransformations(chart, 'kham_thien');

  it('đặt tên biến A, B, C… và tiếp tục AA sau Z', () => {
    expect([0, 1, 2, 25, 26, 27, 51, 52].map(variableName)).toEqual(['A', 'B', 'C', 'Z', 'AA', 'AB', 'AZ', 'BA']);
    expect(relabel([manual('x', 1), manual('y', 2)]).map((c) => c.key)).toEqual(['A', 'B']);
  });

  it('nhận diện Tự Hóa đúng từ dữ liệu Phi Hóa: ly tâm từ chính cung, hướng tâm từ cung đối', () => {
    for (let palace = 0; palace < 12; palace++) {
      const detected = detectSelfTransformations(chart, palace);
      const expected = edges.filter((e) => e.targetPalaceIndex === palace
        && ((e.mode === 'ly_tam' && e.sourcePalaceIndex === palace) || (e.mode === 'huong_tam' && e.sourcePalaceIndex === (palace + 6) % 12)));
      expect(detected.map((d) => [d.mode, d.type, d.star])).toEqual(expected.map((e) => [e.mode, e.type, e.star]));
    }
    const all = Array.from({ length: 12 }, (_, palace) => detectSelfTransformations(chart, palace)).flat();
    expect(all.length).toBeGreaterThan(0);
  });

  it('Tự Hóa thoát khí đưa vào phép trừ, bổ sung khí vào phép cộng, không thêm trùng', () => {
    const palace = Array.from({ length: 12 }, (_, index) => index).find((index) => detectSelfTransformations(chart, index).length > 0)!;
    const detected = detectSelfTransformations(chart, palace);
    const once = addSelfTransformations([manual('Chính tinh miếu', 3)], detected);
    expect(once).toHaveLength(1 + detected.length);
    for (const component of once.filter((c) => c.source === 'tu_hoa')) {
      expect(component.sign).toBe(component.tuHoa!.mode === 'ly_tam' ? -1 : 1);
    }
    expect(addSelfTransformations(once, detected)).toHaveLength(once.length);
    expect(once.map((c) => c.key)).toEqual(once.map((_, index) => variableName(index)));
  });

  it('tổng hợp điểm hiển thị cả dạng chữ và dạng số', () => {
    const components = relabel([manual('A', 3), manual('B', 2), manual('C', 1), manual('D', 2, -1)]);
    expect(summarizeScore('Quan Lộc', components)).toEqual({
      formula: 'Quan Lộc = A + B + C − D', numeric: 'Quan Lộc = 3 + 2 + 1 − 2 = 4 điểm', total: 4,
    });
    const weighted = relabel([manual('A', 2, -1, 1.5), manual('B', 1)]);
    expect(summarizeScore('Mệnh', weighted)).toEqual({ formula: 'Mệnh = −A + B', numeric: 'Mệnh = −3 + 1 = −2 điểm', total: -2 });
    expect(summarizeScore('Mệnh', [])).toEqual({ formula: 'Mệnh = 0', numeric: 'Mệnh = 0 điểm', total: 0 });
  });
});
