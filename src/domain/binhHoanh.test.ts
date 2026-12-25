import { describe, expect, it } from 'vitest';
import { analyzeBinhHoanh, findTuHoaBalances, normalKey, normalizeTerms } from './binhHoanh';
import { dailyBalanceFlow, phatTuong } from './binhHoanh';
import { calculateAllFlyingTransformations } from './tuHoaEngine';
import { collectLayeredTransformations } from './dailyLimits';
import { generateNatalChart } from './tuViEngine';

const t = (text: string) => text.split(' ').map((part) => ({ key: part.slice(1), sign: (part[0] === '-' ? -1 : 1) as 1 | -1 }));

describe('Quan hệ bình hoành', () => {
  const chart = generateNatalChart({ name: 'Canh Thìn', date: '2000-09-25', time: '10:20', gender: 'Nam', calendar: 'solar', forecastYear: 2026 });

  it('chuẩn hóa đại số không phụ thuộc thứ tự biến và triệt tiêu A − A', () => {
    expect(normalKey(t('+A +B'))).toBe(normalKey(t('+B +A')));
    expect(normalKey(t('+A +B -C'))).toBe(normalKey(t('+B -C +A')));
    expect(normalKey(t('+A +B -A'))).toBe(normalKey(t('+B')));
    expect(normalizeTerms(t('+A -A'))).toEqual([]);
    expect(normalKey(t('+A +A'))).not.toBe(normalKey(t('+A')));
  });

  it('dựng biểu thức 12 cung từ Sinh Hóa, Phi Hóa, Tự Hóa, Lưu niên, Nguyệt hạn và gán biến theo nguồn gốc', () => {
    const result = analyzeBinhHoanh(chart, 2026, 3);
    expect(result.expressions).toHaveLength(12);
    const names = result.variables.map((v) => v.name);
    expect(new Set(names).size).toBe(names.length);
    const edges = calculateAllFlyingTransformations(chart, 'kham_thien');
    const layers = collectLayeredTransformations(chart, 2026, 3).layers;
    expect(result.variables.filter((v) => v.layer === 'PHI_HOA')).toHaveLength(edges.filter((e) => e.mode !== 'ly_tam').length);
    expect(result.variables.filter((v) => v.layer === 'TU_HOA')).toHaveLength(edges.filter((e) => e.mode === 'ly_tam').length);
    expect(result.variables.filter((v) => !['PHI_HOA', 'TU_HOA'].includes(v.layer))).toHaveLength(layers.length);
    // Without cancellation every Phi Hóa variable is +1 in its target and −1 in its source, so they sum to zero.
    const raw = analyzeBinhHoanh(chart, 2026, 3, { outgoingIsMinus: true });
    const net = new Map<string, number>();
    for (const expression of raw.expressions) for (const term of expression.terms) net.set(term.variable, (net.get(term.variable) ?? 0) + term.sign);
    for (const variable of raw.variables.filter((v) => v.layer === 'PHI_HOA')) expect(net.get(variable.name) ?? 0).toBe(0);
    for (const variable of raw.variables.filter((v) => v.layer === 'TU_HOA')) expect(net.get(variable.name)).toBe(-1);
  });

  it('chỉ ghi nhận quan hệ khi biểu thức hai vế tương đương sau chuẩn hóa', () => {
    const result = analyzeBinhHoanh(chart, 2026, 3);
    const byIndex = new Map(result.expressions.map((e) => [e.palaceIndex, e]));
    for (const relation of result.relations) {
      const [left, right] = [byIndex.get(relation.left)!, byIndex.get(relation.right)!];
      expect(left.terms.length).toBeGreaterThan(0);
      if (relation.kind === 'dong_nhat') expect(left.strictKey).toBe(right.strictKey);
      if (relation.kind === 'tuong_duong') {
        expect(left.natureKey).toBe(right.natureKey);
        expect(left.strictKey).not.toBe(right.strictKey);
      }
    }
  });

  it('có trọng số thì tính điểm từng vế và tìm thêm quan hệ cân bằng theo điểm', () => {
    const base = analyzeBinhHoanh(chart, 2026, 3);
    const weights = Object.fromEntries(base.variables.map((v) => [v.id, 0]));
    const weighted = analyzeBinhHoanh(chart, 2026, 3, { weights });
    expect(weighted.expressions.filter((e) => e.terms.length).every((e) => e.value === 0)).toBe(true);
    const balanced = weighted.relations.filter((r) => r.kind === 'can_bang_diem');
    expect(balanced.length).toBeGreaterThan(0);
    const structural = new Set(weighted.relations.filter((r) => r.kind !== 'can_bang_diem').map((r) => `${r.left}-${r.right}`));
    expect(balanced.every((r) => !structural.has(`${r.left}-${r.right}`))).toBe(true);
    expect(base.expressions.every((e) => e.value === null)).toBe(true);
  });

  it('cập nhật theo lưu niên và nguyệt hạn', () => {
    const a = analyzeBinhHoanh(chart, 2026, 3);
    const b = analyzeBinhHoanh(chart, 2027, 3);
    const c = analyzeBinhHoanh(chart, 2026, 4, { includeMonth: false });
    const layerIds = (r: typeof a, layer: string) => r.variables.filter((v) => v.layer === layer).map((v) => v.id).join();
    expect(layerIds(a, 'LUU_NIEN')).not.toBe(layerIds(b, 'LUU_NIEN'));
    expect(c.variables.some((v) => v.layer === 'NGUYET_HAN')).toBe(false);
  });

  it('mức tương đương và lớp Hóa điều chỉnh được', () => {
    const strict = analyzeBinhHoanh(chart, 2026, 3);
    const coarse = analyzeBinhHoanh(chart, 2026, 3, { natureLevel: 'type' });
    expect(coarse.relations.length).toBeGreaterThanOrEqual(strict.relations.length);
    expect(coarse.variables.every((v) => ['Lộc', 'Quyền', 'Khoa', 'Kỵ'].includes(v.nature))).toBe(true);
    const phiOnly = analyzeBinhHoanh(chart, 2026, 3, { layers: [] });
    expect(phiOnly.variables.every((v) => v.layer === 'PHI_HOA' || v.layer === 'TU_HOA')).toBe(true);
  });

  it('bình hoành theo Tứ Hóa A/B/C/D: Phụ Mẫu A + B + D = Tật Ách A + B + D nhờ Tật Ách phi Quyền sang Huynh Đệ', () => {
    const name = (index: number) => chart.palaces.find((p) => p.index === index)!.name;
    const balances = findTuHoaBalances(chart, 2026, 11);
    const example = balances.find((b) => name(b.left) === 'Phụ Mẫu' && name(b.right) === 'Tật Ách')!;
    expect(example).toBeDefined();
    expect(example.text).toBe('A + B + D');
    expect(example.rightTerms.map((t) => t.letter).join(' + ')).toBe('A + B + D');
    expect(example.completed).toBe(true);
    expect(example.leftTerms.map((t) => [t.origin, t.type, t.star])).toEqual([
      ['SINH_HOA', 'Lộc', 'Thái Dương'], ['TU_HOA', 'Quyền', 'Thái Dương'], ['TU_HOA', 'Kỵ', 'Văn Xương']]);
    expect(example.rightTerms.map((t) => [t.origin, t.type, t.star, t.toPalaceIndex === null ? null : name(t.toPalaceIndex)])).toEqual([
      ['PHI_NHAP', 'Lộc', 'Cự Môn', 'Tật Ách'], ['PHI_XUAT', 'Quyền', 'Thiên Đồng', 'Huynh Đệ'], ['TU_HOA', 'Kỵ', 'Cự Môn', 'Tật Ách']]);
    for (const balance of balances) {
      expect(balance.leftTerms.map((t) => t.letter).join(' + ')).toBe(balance.rightTerms.map((t) => t.letter).join(' + '));
    }
  });
});


describe('Bình hoành tự nhiên và nhân tạo', async () => {
  const { findNaturalBalances, balanceTimeline, findArtificialBalances, monthLimitPalace } = await import('./binhHoanh');
  const chart = generateNatalChart({ name: 'Canh Thìn', date: '2000-09-25', time: '10:20', gender: 'Nam', calendar: 'solar', forecastYear: 2026 });
  const name = (index: number) => chart.palaces.find((p) => p.index === index)!.name;

  it('cấu trúc gốc có Phụ Mẫu A + B + D = Tật Ách A + B + D', () => {
    const natural = findNaturalBalances(chart);
    expect(natural.some((b) => name(b.left) === 'Phụ Mẫu' && name(b.right) === 'Tật Ách' && b.text === 'A + B + D')).toBe(true);
  });

  it('mốc thời gian chỉ ghi quan hệ chưa có trong cấu trúc gốc', () => {
    const natalKeys = new Set(findNaturalBalances(chart).map((b) => `${Math.min(b.left, b.right)}-${Math.max(b.left, b.right)}:${b.text}`));
    const timeline = balanceTimeline(chart, { toAge: 60 });
    expect(timeline.length).toBeGreaterThan(0);
    for (const milestone of timeline) {
      expect(milestone.age).toBe(milestone.lunarYear - 2000 + 1);
      for (const b of milestone.balances) expect(natalKeys.has(`${Math.min(b.left, b.right)}-${Math.max(b.left, b.right)}:${b.text}`)).toBe(false);
    }
    expect(timeline.find((m) => m.lunarYear === 2026)?.canChi ?? 'Bính Ngọ').toBe('Bính Ngọ');
  });

  it('nhân tạo tháng 11/2026: Quan Lộc (Nguyệt hạn) phi Lộc sang Tài Bạch; Tài Bạch phi Khoa sang Huynh Đệ', () => {
    expect(name(monthLimitPalace(chart, 2026, 11))).toBe('Quan Lộc');
    const balances = findArtificialBalances(chart, 2026, 11);
    const tai = balances.find((b) => name(b.receiver) === 'Tài Bạch' && name(b.partner) === 'Huynh Đệ')!;
    expect(tai.text).toBe('A + C + D');
    expect(tai.rightTerms.map((t) => t.letter).join(' + ')).toBe('A + C + D');
    expect(tai.received).toMatchObject([{ type: 'Lộc', star: 'Liêm Trinh', fromPalaceIndex: tai.monthPalace }]);
    expect(tai.emitted).toMatchObject([{ type: 'Khoa', star: 'Hữu Bật', origin: 'PHI_XUAT' }]);
    expect(tai.leftTerms.map((t) => t.origin).sort()).toEqual(['LUU_NIEN', 'PHI_NHAP', 'PHI_XUAT']);
    expect(tai.rightTerms.map((t) => t.origin).sort()).toEqual(['LUU_NIEN', 'PHI_NHAP', 'SINH_HOA']);
    for (let month = 1; month <= 12; month++) {
      for (const b of findArtificialBalances(chart, 2026, month)) {
        expect(b.received.every((t) => t.fromPalaceIndex === b.monthPalace && t.toPalaceIndex === b.receiver)).toBe(true);
        expect(b.emitted.length).toBeGreaterThan(0);
        expect(b.text).toBe(b.rightTerms.map((t) => t.letter).join(' + '));
      }
    }
  });
});

describe('Nhật hạn di khí', () => {
  it('moves the Nhật hạn palace one palace a day and keeps the relations that palace joins, with Sinh niên + Đại vận + Lưu niên + Nguyệt hạn', () => {
    const chart = generateNatalChart({ name: 'Test', date: '2000-09-25', time: '10:25', gender: 'Nam', calendar: 'solar', forecastYear: 2026 });
    const { all, days } = dailyBalanceFlow(chart, 2026, 11);
    expect(days.length).toBeGreaterThanOrEqual(29);
    for (let i = 1; i < days.length; i++) expect(days[i].row.branchIndex).toBe((days[i - 1].row.branchIndex + 1) % 12);
    for (const { row, balances, diKhi } of days) {
      expect(balances.every((b) => b.left === row.branchIndex || b.right === row.branchIndex)).toBe(true);
      expect(balances.length).toBe(all.filter((b) => b.left === row.branchIndex || b.right === row.branchIndex).length);
      expect(diKhi.every((t) => t.toPalaceIndex === row.branchIndex)).toBe(true);
    }
    const origins = new Set([...all.flatMap((b) => [...b.leftTerms, ...b.rightTerms]), ...days.flatMap((d) => d.khi)].map((t) => t.origin));
    // Mặc định đủ 4 lớp: Sinh niên + Đại vận + Lưu niên + Nguyệt hạn.
    expect(['DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN'].every((o) => origins.has(o as never))).toBe(true);
  });
});

describe('Nhật hạn di khí — cung nhận di khí là cung bị tác động, ngày ứng khi Nhật hạn rơi vào cung đó', () => {
  // Mai Thị Hương Giang, 21/04/1999 giờ Tỵ, nữ: Thiên Di mang Kỵ Đại hạn (Cự Môn), can Kỷ phi Kỵ (Văn Khúc) nhập Phu Thê.
  const chart = generateNatalChart({ name: 'Mai Thị Hương Giang', date: '1999-04-21', time: '10:00', gender: 'Nữ', calendar: 'solar', forecastYear: 2026 });
  const idx = (n: string) => chart.palaces.find((p) => p.name === n)!.index;
  const flow = dailyBalanceFlow(chart, 2026, 11);
  it('Phu Thê nhận Kỵ di khí từ Thiên Di; ngày ứng là ngày Nhật hạn tại Phu Thê', () => {
    const ky = flow.diKhi.find((t) => t.fromPalaceIndex === idx('Thiên Di') && t.type === 'Kỵ')!;
    expect([ky.star, ky.toPalaceIndex]).toEqual(['Văn Khúc', idx('Phu Thê')]);
    const ungDays = flow.days.filter((d) => d.diKhi.some((t) => t === ky));
    expect(ungDays.length).toBeGreaterThan(0);
    expect(ungDays.every((d) => d.row.branchIndex === idx('Phu Thê'))).toBe(true);
    expect(flow.days.filter((d) => d.row.branchIndex === idx('Thiên Di')).every((d) => !d.diKhi.some((t) => t === ky))).toBe(true);
  });
  it('nguồn di khí là cung đang mang Hóa của các lớp đang chọn (mặc định Sinh niên + Đại vận + Lưu niên + Nguyệt hạn)', () => {
    const held = new Set(collectLayeredTransformations(chart, 2026, 11).layers
      .filter((l) => ['NGUYEN_CUC', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN'].includes(l.layer)).map((l) => l.palaceIndex));
    expect(flow.diKhi.every((t) => held.has(t.fromPalaceIndex!) && t.toPalaceIndex !== t.fromPalaceIndex)).toBe(true);
    expect(dailyBalanceFlow(chart, 2026, 11, 'tieu_han', []).diKhi).toHaveLength(0);
    // Sinh niên tự nó cũng động: chỉ bật Sinh Hóa vẫn có di khí từ cung có Hóa sinh niên.
    expect(dailyBalanceFlow(chart, 2026, 11, 'tieu_han', ['NGUYEN_CUC']).diKhi.length).toBeGreaterThan(0);
  });
  it('khuyết khí: chữ thiếu được cân bằng bằng nhận khí hoặc dị khí của chính can cung', () => {
    for (const day of flow.days) {
      const have = new Set(day.khi.map((t) => t.type));
      expect(day.khuyet.map((k) => k.type).every((t) => !have.has(t))).toBe(true);
      expect(have.size + day.khuyet.length).toBe(4);
      for (const k of day.khuyet) {
        expect(k.nhan.every((n) => n.toPalaceIndex === day.row.branchIndex && n.fromPalaceIndex !== day.row.branchIndex && n.type === k.type)).toBe(true);
        if (k.diKhi) expect([k.diKhi.fromPalaceIndex, k.diKhi.type]).toEqual([day.row.branchIndex, k.type]);
        const firstActive = k.nhan.find((n) => n.active);
        expect(k.chosen).toBe(firstActive ?? k.diKhi ?? k.nhan[0] ?? null);
      }
    }
  });
  it('Kỵ di khí vào Phu Thê được tính đúng một lần ở vế Phu Thê', () => {
    for (const b of flow.all) {
      const side = b.left === idx('Phu Thê') ? b.leftTerms : b.right === idx('Phu Thê') ? b.rightTerms : null;
      if (side) expect(side.filter((t) => t.type === 'Kỵ' && t.fromPalaceIndex === idx('Thiên Di')).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('Tượng phát của cung nhận khí', () => {
  it('đơn tượng chưa thành vật; song tượng theo cặp; chữ lặp được nhấn mạnh', () => {
    expect(phatTuong([{ letter: 'D' }])[0]).toMatchObject({ kind: 'don' });
    expect(phatTuong([{ letter: 'A' }, { letter: 'D' }]).map((t) => t.letters)).toEqual(['A + D']);
    const t = phatTuong([{ letter: 'B' }, { letter: 'D' }, { letter: 'D' }]);
    expect(t.map((x) => x.letters)).toEqual(['B + D', 'D + D']);
  });
  it('ngày Nhật hạn tại Phu Thê (Mai Thị Hương Giang): khí gồm Hóa tại cung + di khí, có tượng phát', () => {
    const chart = generateNatalChart({ name: 'Mai Thị Hương Giang', date: '1999-04-21', time: '10:00', gender: 'Nữ', calendar: 'solar', forecastYear: 2026 });
    const pt = chart.palaces.find((p) => p.name === 'Phu Thê')!.index;
    const day = dailyBalanceFlow(chart, 2026, 11).days.find((d) => d.row.branchIndex === pt)!;
    expect(day.khi.filter((t) => t.origin === 'DI_KHI')).toEqual(day.diKhi.slice().sort((a, b) => 'ABCD'.indexOf(a.letter) - 'ABCD'.indexOf(b.letter)));
    expect(day.khi.some((t) => t.origin === 'SINH_HOA' && t.type === 'Kỵ')).toBe(true);
    expect(day.tuong.length).toBeGreaterThan(0);
    expect(day.tuong.some((t) => t.letters === 'B + D')).toBe(true);
  });
});

describe('Nhật hạn phi khí — cung đích có Hóa làm thể thì phát tượng', () => {
  const chart = generateNatalChart({ name: 'Mai Thị Hương Giang', date: '1999-04-21', time: '10:00', gender: 'Nữ', calendar: 'solar', forecastYear: 2026 });
  const idx = (n: string) => chart.palaces.find((p) => p.name === n)!.index;
  const flow = dailyBalanceFlow(chart, 2026, 11);
  it('ngày Nhật hạn tại Thiên Di: Kỵ Văn Khúc phi về Phu Thê gặp Kỵ sinh niên → phát tượng', () => {
    const day = flow.days.find((d) => d.row.branchIndex === idx('Thiên Di'))!;
    expect(day.phiKhi).toHaveLength(4);
    const ky = day.phiKhi.find((p) => p.flight.type === 'Kỵ')!;
    expect([ky.flight.star, ky.flight.toPalaceIndex, ky.level]).toEqual(['Văn Khúc', idx('Phu Thê'), 'sinh_nien']);
    expect(ky.tuong.length).toBeGreaterThan(0);
  });
  it('cung đích không có Hóa nào thì không phát tượng', () => {
    for (const day of flow.days) for (const p of day.phiKhi) {
      expect(p.level === 'none').toBe(p.the.length === 0);
      if (p.level === 'none') expect(p.tuong).toHaveLength(0);
      expect(p.the.every((t) => t.toPalaceIndex === p.flight.toPalaceIndex)).toBe(true);
    }
  });
});

