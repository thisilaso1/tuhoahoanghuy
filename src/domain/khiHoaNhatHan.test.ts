import { describe, expect, it } from 'vitest';
import {
  calculateMonthQi, compareSides, formulaText, pairQualifies, palaceQi, scoreQi, type Letter, type QiEvent,
} from './khiHoaNhatHan';
import { collectLayeredTransformations } from './dailyLimits';
import { calculateDailyLimits } from './dailyLimits';
import { generateNatalChart } from './tuViEngine';
import { findTuHoaBalances } from './binhHoanh';
import { calculateAllFlyingTransformations } from './tuHoaEngine';

const TYPE = { A: 'Lộc', B: 'Quyền', C: 'Khoa', D: 'Kỵ' } as const;
let seq = 0;
const sn = (palace: number, letter: Letter, id = `sn-${seq++}`): QiEvent => ({ id, letter, type: TYPE[letter], star: 'S', kind: 'SINH_NIEN', layer: 'SINH_NIEN',
  sourcePalaceIndex: null, targetPalaceIndex: palace, validity: 'gốc', reason: '' });
const fly = (from: number, to: number, letter: Letter, layer: QiEvent['layer'] = 'LUU_NIEN', id = `f-${seq++}`): QiEvent => ({ id, letter, type: TYPE[letter], star: 'S',
  kind: 'FLIGHT', layer, sourcePalaceIndex: from, targetPalaceIndex: to, validity: 'năm', reason: '' });
const DI = 6, TU = 4;
const f = (events: QiEvent[], p: number) => formulaText(palaceQi(events, p).terms);

describe('Khí hóa Nhật hạn — quy tắc ghi nhận khí', () => {
  it('NH-01: Thiên Di B+C phi A sang Tử Tức đang có B → Di = B+C, Tử = A+B; không cộng/trừ A tại Di', () => {
    const events = [sn(DI, 'B'), sn(DI, 'C'), sn(TU, 'B'), fly(DI, TU, 'A')];
    expect(f(events, DI)).toBe('B + C');
    expect(f(events, TU)).toBe('A + B');
    expect(palaceQi(events, DI).outgoing.map((e) => e.letter)).toEqual(['A']);
  });
  it('NH-02: Thiên Di đã có A độc lập và vẫn phi A đi → A hiện hữu được giữ', () => {
    const events = [sn(DI, 'A'), sn(DI, 'B'), fly(DI, TU, 'A')];
    expect(f(events, DI)).toBe('A + B');
  });
  it('NH-03: cung B+C nhận A từ cung khác → A+B+C', () => {
    expect(f([sn(DI, 'B'), sn(DI, 'C'), fly(TU, DI, 'A')], DI)).toBe('A + B + C');
  });
  it('NH-04: Di=B+C, Tử=B+A chưa có khí bổ sung → khác tổ hợp; Di thiếu A, Tử thiếu C', () => {
    const c = compareSides([{ letter: 'B' }, { letter: 'C' }], [{ letter: 'B' }, { letter: 'A' }]);
    expect(c.identical).toBe(false);
    expect(c.commonText).toBe('B');
    expect(c.missingLeftText).toBe('A');
    expect(c.missingRightText).toBe('C');
  });
  it('NH-05: Di nhận A, Tử nhận C hợp lệ → hai vế đồng nhất A+B+C', () => {
    const events = [sn(DI, 'B'), sn(DI, 'C'), sn(TU, 'B'), fly(DI, TU, 'A'), fly(9, DI, 'A', 'NGUYET_HAN'), fly(9, TU, 'C', 'NGUYET_HAN')];
    const c = compareSides(palaceQi(events, DI).terms, palaceQi(events, TU).terms);
    expect(c.identical).toBe(true);
    expect(f(events, DI)).toBe('A + B + C');
  });
  it('NH-06: chỉ Di nhận A → chưa đồng nhất', () => {
    const events = [sn(DI, 'B'), sn(DI, 'C'), sn(TU, 'B'), fly(DI, TU, 'A'), fly(9, DI, 'A')];
    expect(compareSides(palaceQi(events, DI).terms, palaceQi(events, TU).terms).identical).toBe(false);
  });
  it('NH-07: điểm bằng nhau nhưng khác hóa tượng → không đồng nhất', () => {
    const left = [{ letter: 'A' as Letter }, { letter: 'D' as Letter }];
    const right = [{ letter: 'B' as Letter }, { letter: 'C' as Letter }];
    const w = { A: 4, B: 2, C: 3, D: 1 };
    expect(scoreQi({ terms: left as QiEvent[], selfHoa: [] }, w).value).toBe(scoreQi({ terms: right as QiEvent[], selfHoa: [] }, w).value);
    expect(compareSides(left, right).identical).toBe(false);
  });
  it('NH-08: cùng ID phi nhập xuất hiện nhiều nơi → chỉ tính một lần', () => {
    const e = fly(1, DI, 'B', 'LUU_NIEN', 'same');
    expect(f([e, { ...e }, { ...e }], DI)).toBe('B');
  });
  it('NH-09: hai đường phi nhập B độc lập → giữ hai B', () => {
    expect(f([fly(1, DI, 'B', 'LUU_NIEN'), fly(2, DI, 'B', 'NGUYET_HAN')], DI)).toBe('B + B');
  });
  it('NH-10: Tự Hóa chưa định lượng → hiển thị riêng, không cộng/trừ, điểm tạm tính', () => {
    const self: QiEvent = { id: 'th', letter: 'D', type: 'Kỵ', star: 'S', kind: 'TU_HOA', layer: 'NATAL', sourcePalaceIndex: DI, targetPalaceIndex: DI,
      validity: 'gốc', selfDirection: 'LY_TAM', reason: '' };
    const qi = palaceQi([sn(DI, 'B'), self], DI);
    expect(formulaText(qi.terms)).toBe('B');
    expect(qi.selfHoa).toHaveLength(1);
    expect(scoreQi(qi, { B: 2 })).toMatchObject({ status: 'partial', value: 2 });
  });
  it('NH-12: đổi trọng số → điểm đổi, công thức giữ nguyên; thiếu trọng số → chưa tính', () => {
    const qi = palaceQi([sn(DI, 'B'), sn(DI, 'C')], DI);
    expect(scoreQi(qi, { B: 2, C: 3 }).value).toBe(5);
    expect(scoreQi(qi, { B: 1, C: 1 }).value).toBe(2);
    expect(scoreQi(qi, { B: 1 })).toMatchObject({ status: 'no_weights', value: null });
    expect(formulaText(qi.terms)).toBe('B + C');
  });
  it('NH-14: phi xuất không kèm đường phi ngược → không tự sinh đường ngược', () => {
    const events = [sn(TU, 'A'), fly(DI, TU, 'A')];
    expect(palaceQi(events, DI).terms).toHaveLength(0);
    expect(compareSides(palaceQi(events, DI).terms, palaceQi(events, TU).terms).identical).toBe(false);
  });
  it('NH-15: Lưu niên và Nguyệt hạn nhập khác nhau vào cùng cung → đủ cả hai lớp, truy vết được nguồn', () => {
    const qi = palaceQi([fly(1, DI, 'A', 'LUU_NIEN'), fly(2, DI, 'D', 'NGUYET_HAN')], DI);
    expect(formulaText(qi.terms)).toBe('A + D');
    expect(qi.terms.map((t) => [t.layer, t.sourcePalaceIndex])).toEqual([['LUU_NIEN', 1], ['NGUYET_HAN', 2]]);
  });
});

describe('Khí hóa Nhật hạn — Tam tượng nhất vật (giáo trình Đại Hoa tr.71–72)', () => {
  const ls = (...xs: Letter[]) => xs.map((letter) => ({ letter }));
  it('đơn tượng đồng nhất (C = C) không đạt điều kiện ★', () => {
    const c = compareSides(ls('C'), ls('C'));
    expect(c.identical).toBe(true);
    expect(c.tier).toBe('don');
    expect(pairQualifies(c, 'song')).toBe(false);
    expect(pairQualifies(c, 'song_or_dong_to')).toBe(false);
  });
  it('song tượng đồng nhất đạt "song", chưa đạt "tam"; tam tượng đạt cả hai', () => {
    const song = compareSides(ls('B', 'C'), ls('C', 'B'));
    expect([song.tier, pairQualifies(song, 'song'), pairQualifies(song, 'tam')]).toEqual(['song', true, false]);
    const tam = compareSides(ls('A', 'B', 'C'), ls('C', 'A', 'B'));
    expect([tam.tier, pairQualifies(tam, 'tam')]).toEqual(['tam', true]);
  });
  it('đơn tượng đồng tổ bất đồng cung: A ở vế này, D ở vế kia → song tượng (Lộc theo Kỵ)', () => {
    const c = compareSides(ls('A'), ls('D'));
    expect(c.identical).toBe(false);
    expect(c.dongTo).toEqual(['A ↔ D: Lộc theo Kỵ (Lộc nhân Kỵ quả)']);
    expect(pairQualifies(c, 'song_or_dong_to')).toBe(true);
    expect(pairQualifies(c, 'song')).toBe(false);
    expect(compareSides(ls('B'), ls('C')).dongTo).toHaveLength(1);
    expect(compareSides(ls('A', 'D'), ls('D')).dongTo).toHaveLength(0); // vế trái đã có cả hai chữ của nhóm
    expect(compareSides(ls('A'), ls('C')).dongTo).toHaveLength(0); // khác nhóm
  });
});

describe('Khí hóa Nhật hạn — tích hợp lá số', () => {
  const chart = generateNatalChart({ name: 'Test', date: '2000-09-25', time: '10:25', gender: 'Nam', calendar: 'solar', forecastYear: 2026 });

  it('NH-11: số ngày, cung Nhật hạn và ngày âm/dương đúng engine (tháng 29 và 30 ngày)', () => {
    for (const month of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const qi = calculateMonthQi(chart, 2026, month);
      const daily = calculateDailyLimits(chart, 2026, month);
      expect(qi.days.map((d) => [d.row.lunarDay, d.row.solarDate, d.row.branchIndex])).toEqual(daily.rows.map((r) => [r.lunarDay, r.solarDate, r.branchIndex]));
      expect([29, 30]).toContain(qi.days.length);
      expect(qi.days[0].row.branchIndex).toBe(qi.monthStartBranchIndex);
    }
    const lengths = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => calculateMonthQi(chart, 2026, m).days.length));
    expect([...lengths].sort()).toEqual([29, 30]);
  });

  it('NH-13: không có lớp phi hóa Nhật hạn riêng; mỗi cung chỉ gồm Sinh niên + Lưu niên + Nguyệt hạn nhập', () => {
    const qi = calculateMonthQi(chart, 2026, 11);
    expect(new Set(qi.events.map((e) => e.layer))).toEqual(new Set(['SINH_NIEN', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN', 'NATAL']));
    expect(qi.days.every((d) => d.dailyEvents.length === 0)).toBe(true); // Lưu nhật mặc định tắt
    const total = qi.palaces.reduce((sum, p) => sum + p.terms.length, 0);
    const flights = qi.events.filter((e) => e.kind === 'FLIGHT').length;
    expect(total).toBe(4 + flights); // Sinh niên + Lưu niên + Nguyệt hạn, mỗi bản ghi đúng một lần
    expect(qi.palaces.every((p) => p.terms.every((t) => t.layer !== 'NATAL'))).toBe(true);
    for (const day of qi.days) {
      expect(day.palace.palaceIndex).toBe(day.row.branchIndex);
      for (const pair of day.pairs) expect(pair.comparison.identical).toBe(compareSides(pair.left.terms, pair.right.terms).identical);
    }
  });

  it('Nguyệt hạn nhập = can của cung Nguyệt hạn phi Hóa (không dùng can tháng); hóa vào chính nó là Tự Hóa, không phi nhập', () => {
    // 25/09/2000 nam, tháng 11/2026: Nguyệt hạn tại Quan Lộc can Giáp → Lộc Liêm Trinh nhập Tài Bạch.
    const qi = calculateMonthQi(chart, 2026, 11);
    const monthPalace = qi.monthStartBranchIndex;
    const palace = chart.palaces.find((p) => p.index === monthPalace)!;
    expect(palace.name).toBe('Quan Lộc');
    const flights = qi.events.filter((e) => e.layer === 'NGUYET_HAN');
    const expected = calculateAllFlyingTransformations(chart, 'kham_thien')
      .filter((e) => e.sourcePalaceIndex === monthPalace && e.targetPalaceIndex !== monthPalace);
    expect(flights.map((e) => [e.type, e.star, e.targetPalaceIndex])).toEqual(expected.map((e) => [e.type, e.star, e.targetPalaceIndex]));
    expect(flights.every((e) => e.sourcePalaceIndex === monthPalace && e.targetPalaceIndex !== monthPalace)).toBe(true);
    const taiBach = chart.palaces.find((p) => p.name === 'Tài Bạch')!.index;
    expect(qi.palaces[taiBach].terms.some((t) => t.layer === 'NGUYET_HAN' && t.type === 'Lộc' && t.star === 'Liêm Trinh')).toBe(true);
  });

  it('Lưu niên nhập = can của cung Lưu niên Mệnh phi Hóa (không dùng can năm); hóa vào chính nó không thành phi nhập', () => {
    const qi = calculateMonthQi(chart, 2026, 11);
    const yearPalace = chart.palaces.find((p) => p.branch === 'Ngọ')!.index; // năm Bính Ngọ 2026
    const flights = qi.events.filter((e) => e.layer === 'LUU_NIEN');
    const expected = calculateAllFlyingTransformations(chart, 'kham_thien')
      .filter((e) => e.sourcePalaceIndex === yearPalace && e.targetPalaceIndex !== yearPalace);
    expect(flights.map((e) => [e.type, e.star, e.targetPalaceIndex])).toEqual(expected.map((e) => [e.type, e.star, e.targetPalaceIndex]));
    expect(flights.every((e) => e.sourcePalaceIndex === yearPalace)).toBe(true);
  });

  it('Đại hạn nhập = can cung Đại hạn phi Hóa; tắt được', () => {
    const { decadePalaceIndex } = collectLayeredTransformations(chart, 2026, 11);
    const qi = calculateMonthQi(chart, 2026, 11);
    const decade = qi.events.filter((e) => e.layer === 'DAI_HAN');
    const expected = calculateAllFlyingTransformations(chart, 'kham_thien')
      .filter((e) => e.sourcePalaceIndex === decadePalaceIndex && e.targetPalaceIndex !== decadePalaceIndex);
    expect(decade.map((e) => [e.type, e.targetPalaceIndex])).toEqual(expected.map((e) => [e.type, e.targetPalaceIndex]));
    expect(calculateMonthQi(chart, 2026, 11, 'tieu_han', { includeDecade: false }).events.some((e) => e.layer === 'DAI_HAN')).toBe(false);
  });

  it('Lưu nhật (bật): can cung Nhật hạn phi đi — là phi xuất của cung Nhật hạn, phi nhập của cung nhận, đổi theo ngày', () => {
    const qi = calculateMonthQi(chart, 2026, 11, 'tieu_han', { includeDaily: true });
    for (const day of qi.days.slice(0, 3)) {
      expect(day.dailyEvents.length).toBeGreaterThan(0);
      expect(day.dailyEvents.every((e) => e.sourcePalaceIndex === day.row.branchIndex && e.targetPalaceIndex !== day.row.branchIndex)).toBe(true);
      expect(day.palace.terms.some((t) => t.layer === 'LUU_NHAT')).toBe(false);
      expect(day.palace.outgoing.filter((t) => t.layer === 'LUU_NHAT')).toHaveLength(day.dailyEvents.length);
      const target = day.dailyEvents[0].targetPalaceIndex;
      expect(day.palaces[target].terms.some((t) => t.id === day.dailyEvents[0].id)).toBe(true);
    }
    expect(qi.palaces.every((p) => p.terms.every((t) => t.layer !== 'LUU_NHAT'))).toBe(true);
  });

  it('regression: bộ nhận diện Bình hoành A·B·C·D và Phi Hóa hiện có không đổi', () => {
    expect(findTuHoaBalances(chart, 2026, 11, { layers: ['NGUYEN_CUC'] }).length).toBeGreaterThan(0);
  });
});
