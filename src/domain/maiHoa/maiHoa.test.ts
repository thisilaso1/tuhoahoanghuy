import { describe, expect, it } from 'vitest';
import {
  BRANCH_ELEMENT, HEXAGRAMS, PALACE_TABLE_SIZE, RULE_VERSION, TRIGRAMS, buildCalendarContext, buildSixLines, calculateMaiHoa,
  castFromDigitHalves, castMaiHoa6, defaultCastingDateTime, findHiddenSpirits, findLongitudeMoment, hexagramByLines, hexagramByNumber, kinshipOf,
  lapXuanUtcMs, marksFor, modPositive, naJiaOf, parseDigitBoxes, parseLocalDateTime, pureHexagramOf, shenShaFor, solarTermAt,
  splitPastedDigits, strengthOf, utcMsToLocal, validateBirthDate, validateMaiHoaInput, voidBranchesOf,
} from './index';

const FIXTURE = { numbers: [2, 4, 1, 3, 7, 8], castingLocalDateTime: '2026-12-19T16:49:01' };
const localIso = (ms: number) => { const t = utcMsToLocal(ms); return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}T${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}:${String(t.second).padStart(2, '0')}`; };

describe('Mai Hoa casting', () => {
  it('modPositive maps a zero remainder to n', () => {
    expect(modPositive(16, 8)).toBe(8);
    expect(modPositive(7, 8)).toBe(7);
    expect(modPositive(0, 6)).toBe(6);
    expect(modPositive(25, 6)).toBe(1);
  });

  it('Test 1 – 8-digit split fixture 24103528', () => {
    const r = castFromDigitHalves([2, 4, 1, 0, 3, 5, 2, 8]);
    expect([r.sumUpper, r.sumLower, r.sum]).toEqual([7, 18, 25]);
    expect([r.upperNumber, r.lowerNumber, r.movingLine]).toEqual([7, 2, 1]);
    expect(r.main).toMatchObject({ number: 41, name: 'Sơn Trạch Tổn', upper: 'Cấn', lower: 'Đoài' });
    expect(r.main.palace).toMatchObject({ palace: 'Cấn', shi: 3, ying: 6, stage: 'Tam thế' });
    expect(r.mutual).toMatchObject({ number: 24, name: 'Địa Lôi Phục' });
    expect(r.mutual.palace.palace).toBe('Khôn');
    expect(r.changed).toMatchObject({ number: 4, name: 'Sơn Thủy Mông' });
    expect(r.changed.palace.palace).toBe('Ly');
  });

  it('mutual hexagram comes from the main lines and the changed one flips only the moving line', () => {
    for (let s1 = 0; s1 <= 27; s1++) {
      const digits = [Math.min(9, s1), Math.min(9, Math.max(0, s1 - 9)), Math.max(0, s1 - 18), 1, 2, 3];
      const r = castMaiHoa6(digits);
      const h = r.main.lines;
      expect(r.mutual.lines).toEqual([h[1], h[2], h[3], h[2], h[3], h[4]]);
      const diffs = r.changed.lines.map((b, i) => (b === h[i] ? 0 : 1));
      expect(diffs.reduce((a: number, b) => a + b, 0)).toBe(1);
      expect(diffs[r.movingLine - 1]).toBe(1);
    }
  });

  it('Test 3 – 0 0 0 0 0 0 gives Thuần Khôn with line 6 moving', () => {
    const r = castMaiHoa6([0, 0, 0, 0, 0, 0]);
    expect(r.main.name).toBe('Thuần Khôn');
    expect([r.upperNumber, r.lowerNumber, r.movingLine]).toEqual([8, 8, 6]);
    expect(r.changed.name).toBe('Sơn Địa Bác');
  });

  it('every moving line position 1..6 is reachable', () => {
    const seen = new Set<number>();
    for (let f = 0; f <= 9; f++) for (let e = 0; e <= 9; e++) seen.add(castMaiHoa6([1, 1, 1, 0, e, f]).movingLine);
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('rejects wrong digit input', () => {
    expect(() => castMaiHoa6([1, 2, 3, 4, 5])).toThrow();
    expect(() => castMaiHoa6([1, 2, 3, 4, 5, 10])).toThrow();
    expect(() => castMaiHoa6([1, 2, 3, 4, 5, -1])).toThrow();
    expect(() => castMaiHoa6([1, 2, 3, 4, 5, 1.5])).toThrow();
    expect(parseDigitBoxes(['1', '2', '3', '4', '5', ''])).toHaveProperty('error');
    expect(parseDigitBoxes(['1', '2', '3', '4', '5', '12'])).toHaveProperty('error');
    expect(parseDigitBoxes(['1', '2', '3', '4', '5', '-1'])).toHaveProperty('error');
    expect(parseDigitBoxes(['1', '2', '3', '4', '5', 'a'])).toHaveProperty('error');
    expect(parseDigitBoxes(['0', '1', '2', '0', '4', '5'])).toEqual({ numbers: [0, 1, 2, 0, 4, 5] });
  });

  it('pasting keeps leading zeros and rejects bad strings', () => {
    expect(splitPastedDigits('012045')).toEqual({ boxes: ['0', '1', '2', '0', '4', '5'] });
    expect(splitPastedDigits(' 0 1 2-0,4 5 ')).toEqual({ boxes: ['0', '1', '2', '0', '4', '5'] });
    expect(splitPastedDigits('01204')).toHaveProperty('error');
    expect(splitPastedDigits('0120456')).toHaveProperty('error');
    expect(splitPastedDigits('01a045')).toHaveProperty('error');
  });
});

describe('Hexagram catalog and Bát Cung', () => {
  it('has 64 unique line patterns with King Wen numbers 1..64', () => {
    expect(HEXAGRAMS).toHaveLength(64);
    expect(PALACE_TABLE_SIZE).toBe(64);
    expect(new Set(HEXAGRAMS.map((h) => h.lines.join(''))).size).toBe(64);
    HEXAGRAMS.forEach((h, i) => expect(h.number).toBe(i + 1));
  });

  it('lines run bottom-up: lower trigram = lines 1-3, upper = lines 4-6, and names match the trigram images', () => {
    for (const h of HEXAGRAMS) {
      const lower = TRIGRAMS.find((t) => t.name === h.lower)!;
      const upper = TRIGRAMS.find((t) => t.name === h.upper)!;
      expect(h.lines.slice(0, 3)).toEqual(lower.lines);
      expect(h.lines.slice(3)).toEqual(upper.lines);
      if (h.upper === h.lower) expect(h.name).toBe(`Thuần ${h.upper}`);
      else expect(h.name.startsWith(`${upper.image} ${lower.image} `)).toBe(true);
      expect(hexagramByLines(h.lines)).toBe(h);
    }
  });

  it('every palace holds 8 hexagrams with the stage / Thế sequence, Ứng three lines away', () => {
    const stages = ['Bản cung', 'Nhất thế', 'Nhị thế', 'Tam thế', 'Tứ thế', 'Ngũ thế', 'Du hồn', 'Quy hồn'];
    for (const t of TRIGRAMS) {
      const members = HEXAGRAMS.filter((h) => h.palace.palace === t.name);
      expect(members).toHaveLength(8);
      expect(members.map((h) => h.palace.stage).sort()).toEqual([...stages].sort());
      for (const h of members) {
        expect(h.palace.element).toBe(t.element);
        expect(Math.abs(h.palace.shi - h.palace.ying)).toBe(3);
      }
      expect(pureHexagramOf(t.name).palace).toMatchObject({ stage: 'Bản cung', shi: 6, ying: 3 });
    }
  });

  it('spot-checks well-known palace members', () => {
    const expectPalace = (n: number, palace: string, stage: string, shi: number) =>
      expect(hexagramByNumber(n).palace).toMatchObject({ palace, stage, shi });
    expectPalace(44, 'Càn', 'Nhất thế', 1); // Cấu
    expectPalace(33, 'Càn', 'Nhị thế', 2); // Độn
    expectPalace(35, 'Càn', 'Du hồn', 4); // Tấn
    expectPalace(14, 'Càn', 'Quy hồn', 3); // Đại Hữu
    expectPalace(36, 'Khảm', 'Du hồn', 4); // Minh Di
    expectPalace(7, 'Khảm', 'Quy hồn', 3); // Sư
    expectPalace(53, 'Cấn', 'Quy hồn', 3); // Tiệm
    expectPalace(8, 'Khôn', 'Quy hồn', 3); // Tỷ
    expectPalace(17, 'Chấn', 'Quy hồn', 3); // Tùy
    expectPalace(18, 'Tốn', 'Quy hồn', 3); // Cổ
    expectPalace(13, 'Ly', 'Quy hồn', 3); // Đồng Nhân
    expectPalace(54, 'Đoài', 'Quy hồn', 3); // Quy Muội
  });

  it('scans all 64 hexagrams × 6 moving lines', () => {
    const calendar = buildCalendarContext(FIXTURE.castingLocalDateTime);
    for (const h of HEXAGRAMS) {
      for (let moving = 1; moving <= 6; moving++) {
        const lines: number[] = [...h.lines];
        lines[moving - 1] = 1 - lines[moving - 1];
        const changed = hexagramByLines(lines);
        const result = buildSixLines(h, changed, moving, calendar);
        expect(result.rows.filter((r) => r.isMoving).map((r) => r.position)).toEqual([moving]);
        expect(result.rows.filter((r) => r.isShi).map((r) => r.position)).toEqual([h.palace.shi]);
        expect(result.rows.filter((r) => r.isYing).map((r) => r.position)).toEqual([h.palace.ying]);
        // Phục thần chỉ gồm Lục Thân vắng mặt, đủ mọi vị trí trong quẻ thuần.
        const present = new Set(result.rows.map((r) => r.main.kinship));
        for (const hidden of result.hiddenSpirits) expect(present.has(hidden.kinship)).toBe(false);
        const pure = naJiaOf(pureHexagramOf(h.palace.palace));
        const expected = pure.filter((l) => !present.has(kinshipOf(l.element, h.palace.element))).map((l) => l.position);
        expect(result.hiddenSpirits.map((s) => s.position)).toEqual(expected);
        expect(new Set([...present, ...result.hiddenSpirits.map((s) => s.kinship)]).size).toBe(5);
      }
    }
  });
});

describe('Lục Hào rules', () => {
  it('kinship and month strength relations', () => {
    expect(kinshipOf('Thổ', 'Thổ')).toBe('Huynh Đệ');
    expect(kinshipOf('Hỏa', 'Thổ')).toBe('Phụ Mẫu');
    expect(kinshipOf('Kim', 'Thổ')).toBe('Tử Tôn');
    expect(kinshipOf('Mộc', 'Thổ')).toBe('Quan Quỷ');
    expect(kinshipOf('Thủy', 'Thổ')).toBe('Thê Tài');
    expect(['Thủy', 'Mộc', 'Kim', 'Thổ', 'Hỏa'].map((e) => strengthOf(e as never, 'Thủy'))).toEqual(['Vượng', 'Tướng', 'Hưu', 'Tù', 'Tử']);
  });

  it('Tuần Không of Đinh Mão is Tuất/Hợi; of Giáp Tuất is Thân/Dậu', () => {
    expect(voidBranchesOf({ stem: 'Đinh', branch: 'Mão' })).toEqual(['Tuất', 'Hợi']);
    expect(voidBranchesOf({ stem: 'Giáp', branch: 'Tuất' })).toEqual(['Thân', 'Dậu']);
    expect(voidBranchesOf({ stem: 'Quý', branch: 'Hợi' })).toEqual(['Tý', 'Sửu']);
  });

  it('thần sát tables', () => {
    expect(shenShaFor('Đinh', 'Mão')).toEqual({ loc: 'Ngọ', ma: 'Tỵ', daoHoa: 'Tý', quyNhan: ['Hợi', 'Dậu'] });
    expect(shenShaFor('Giáp', 'Thân')).toEqual({ loc: 'Dần', ma: 'Dần', daoHoa: 'Dậu', quyNhan: ['Sửu', 'Mùi'] });
    expect(shenShaFor('Bính', 'Ngọ')).toMatchObject({ loc: 'Tỵ', ma: 'Thân', daoHoa: 'Mão' });
    expect(shenShaFor('Mậu', 'Dậu')).toMatchObject({ loc: 'Tỵ', ma: 'Hợi', daoHoa: 'Ngọ' });
    expect(shenShaFor('Tân', 'Tý').quyNhan).toEqual(['Dần', 'Ngọ']);
    expect(shenShaFor('Quý', 'Tý')).toMatchObject({ loc: 'Tý', quyNhan: ['Mão', 'Tỵ'] });
    expect(marksFor('Dần', shenShaFor('Giáp', 'Thân'))).toEqual(['L', 'M']);
  });

  it('Phục thần: Thiên Sơn Độn lacks Tử Tôn and Thê Tài, shown at hào 1 and hào 2 of Thuần Càn', () => {
    const don = hexagramByNumber(33);
    const r = buildSixLines(don, hexagramByNumber(44), 2, buildCalendarContext(FIXTURE.castingLocalDateTime));
    expect(r.missingKinships.sort()).toEqual(['Thê Tài', 'Tử Tôn']);
    expect(r.hiddenSpirits.map((s) => [s.position, s.kinship, s.stem + ' ' + s.branch])).toEqual([[1, 'Tử Tôn', 'Giáp Tý'], [2, 'Thê Tài', 'Giáp Dần']]);
  });

  it('Phục thần: a missing kinship that sits on two lines of the pure hexagram is returned at both', () => {
    // Thuần Càn: Phụ Mẫu (Thổ) ở hào 3 (Thìn) và hào 6 (Tuất).
    const r = findHiddenSpirits(['Tử Tôn', 'Thê Tài', 'Quan Quỷ', 'Huynh Đệ'], 'Càn');
    expect(r.missingKinships).toEqual(['Phụ Mẫu']);
    expect(r.hiddenSpirits.map((s) => [s.position, s.kinship, s.stem + ' ' + s.branch])).toEqual([[3, 'Phụ Mẫu', 'Giáp Thìn'], [6, 'Phụ Mẫu', 'Nhâm Tuất']]);
    // Mỗi quẻ thuần có đúng một Lục Thân lặp lại; với bảng Nạp Giáp này không quẻ nào trong 64 quẻ thiếu đúng loại đó,
    // nên trường hợp hai vị trí chỉ phát sinh qua hàm tổng quát (được giữ sẵn cho dị bản sau).
    const calendar = buildCalendarContext(FIXTURE.castingLocalDateTime);
    for (const h of HEXAGRAMS) {
      const result = buildSixLines(h, h, 1, calendar);
      for (const k of result.missingKinships) {
        const positions = result.rows.filter((row) => row.hidden?.kinship === k).map((row) => row.position);
        expect(positions).toEqual(result.hiddenSpirits.filter((s) => s.kinship === k).map((s) => s.position));
      }
    }
  });

  it('Lục Thú start by day stem', () => {
    const r = (stem: string) => buildSixLines(hexagramByNumber(1), hexagramByNumber(44), 1,
      { day: { stem: stem as never, branch: 'Tý' }, monthCommander: { branch: 'Tý', element: 'Thủy' }, voidBranches: ['Tuất', 'Hợi'] }).rows[0].beast;
    expect([r('Giáp'), r('Ất'), r('Bính'), r('Đinh'), r('Mậu'), r('Kỷ'), r('Canh'), r('Tân'), r('Nhâm'), r('Quý')]).toEqual(
      ['Thanh Long', 'Thanh Long', 'Chu Tước', 'Chu Tước', 'Câu Trần', 'Đằng Xà', 'Bạch Hổ', 'Bạch Hổ', 'Huyền Vũ', 'Huyền Vũ']);
  });

  it('Quái thân: yang Thế counts from Tý, present on the hexagram', () => {
    // Thuần Càn: Thế hào 6 dương → Tý + 5 = Tỵ; Càn has no Tỵ line → bất hiện.
    const qian = buildSixLines(hexagramByNumber(1), hexagramByNumber(44), 1, buildCalendarContext(FIXTURE.castingLocalDateTime));
    expect(qian.quaiThan).toMatchObject({ branch: 'Tỵ', present: false, label: 'Quái thân: Tỵ (Bất hiện)' });
    // Thiên Phong Cấu: Thế hào 1 dương? hào 1 của Cấu là âm → Ngọ; Cấu có Nhâm Ngọ ở hào 4 → hiện.
    const gou = buildSixLines(hexagramByNumber(44), hexagramByNumber(1), 1, buildCalendarContext(FIXTURE.castingLocalDateTime));
    expect(gou.quaiThan).toMatchObject({ branch: 'Ngọ', present: true, positions: [4] });
    expect(gou.rows[3].isQuaiThan).toBe(true);
  });
});

describe('Calendar context', () => {
  it('Test 2 calendar: 19/12/2026 16:49:01', () => {
    const c = buildCalendarContext(FIXTURE.castingLocalDateTime);
    expect(c.castingAtUtc).toBe('2026-12-19T09:49:01.000Z');
    expect(c.hour).toEqual({ stem: 'Mậu', branch: 'Thân' });
    expect(c.day).toEqual({ stem: 'Đinh', branch: 'Mão' });
    expect(c.month).toEqual({ stem: 'Canh', branch: 'Tý' });
    expect(c.year).toEqual({ stem: 'Bính', branch: 'Ngọ' });
    expect(c.lunar).toEqual({ day: 11, month: 11, year: 2026, isLeap: false });
    expect(c.solarTerm.name).toBe('Đại Tuyết');
    expect(c.dayGod).toEqual({ branch: 'Mão', element: 'Mộc' });
    expect(c.monthCommander).toEqual({ branch: 'Tý', element: 'Thủy' });
    expect(c.voidBranches).toEqual(['Tuất', 'Hợi']);
  });

  it('solar term moments agree with published values within 15 minutes', () => {
    const near = (ms: number, iso: string) => expect(Math.abs(ms - Date.parse(iso))).toBeLessThan(15 * 60_000);
    near(lapXuanUtcMs(2024), '2024-02-04T08:27:00Z');
    near(findLongitudeMoment(0, Date.UTC(2024, 2, 20)), '2024-03-20T03:06:00Z');
    near(findLongitudeMoment(270, Date.UTC(2026, 11, 21)), '2026-12-21T20:50:00Z');
    near(findLongitudeMoment(90, Date.UTC(2025, 5, 21)), '2025-06-21T02:42:00Z');
  });

  it('Lập Xuân boundary switches month Sửu→Dần and the Lục Hào year, while the lunar year follows Tết', () => {
    const lapXuan = lapXuanUtcMs(2027);
    const before = buildCalendarContext(localIso(lapXuan - 60_000));
    const after = buildCalendarContext(localIso(lapXuan + 60_000));
    expect(before.solarTerm.name).toBe('Đại Hàn');
    expect(after.solarTerm.name).toBe('Lập Xuân');
    expect(before.month).toEqual({ stem: 'Tân', branch: 'Sửu' });
    expect(after.month).toEqual({ stem: 'Nhâm', branch: 'Dần' });
    expect(before.year).toEqual({ stem: 'Bính', branch: 'Ngọ' });
    expect(after.year).toEqual({ stem: 'Đinh', branch: 'Mùi' });
    // Tết Đinh Mùi là 06/02/2027, sau Lập Xuân: năm âm lịch vẫn là Bính Ngọ.
    expect(after.lunarYear).toEqual({ stem: 'Bính', branch: 'Ngọ' });
    expect(after.lunar.year).toBe(2026);
  });

  it('every solar term moment flips the term name', () => {
    const start = Date.UTC(2026, 0, 1);
    let t = solarTermAt(start);
    for (let i = 0; i < 24; i++) {
      const next = t.nextUtcMs;
      expect(solarTermAt(next - 1000).name).toBe(t.name);
      t = solarTermAt(next + 1000);
      expect(t.startUtcMs).toBe(next);
    }
  });

  it('giờ Tý boundary at 23:00 and day change at 00:00', () => {
    const a = buildCalendarContext('2026-12-19T22:59:59');
    const b = buildCalendarContext('2026-12-19T23:00:00');
    const c = buildCalendarContext('2026-12-20T00:00:00');
    const d = buildCalendarContext('2026-12-20T00:59:59');
    const e = buildCalendarContext('2026-12-20T01:00:00');
    expect(a.hour).toEqual({ stem: 'Tân', branch: 'Hợi' });
    expect(b.day).toEqual({ stem: 'Đinh', branch: 'Mão' }); // ngày chưa đổi trước 00:00
    expect(b.hourBranch).toBe('Tý');
    expect(b.hour).toEqual({ stem: 'Nhâm', branch: 'Tý' }); // Can giờ theo ngày Mậu Thìn kế tiếp (Mậu → Nhâm Tý)
    expect(c.day).toEqual({ stem: 'Mậu', branch: 'Thìn' });
    expect(c.hour).toEqual(b.hour);
    expect(d.hour).toEqual({ stem: 'Nhâm', branch: 'Tý' });
    expect(buildCalendarContext('2026-12-19T00:30:00').hour).toEqual({ stem: 'Canh', branch: 'Tý' }); // ngày Đinh Mão
    expect(e.hour).toEqual({ stem: 'Quý', branch: 'Sửu' });
  });

  it('leap lunar month is reported (tháng 6 nhuận 2025)', () => {
    const c = buildCalendarContext('2025-07-30T10:00:00');
    expect(c.lunar).toMatchObject({ month: 6, isLeap: true, year: 2025 });
    expect(c.month.branch).toBe('Mùi'); // nguyệt kiến theo tiết khí (Tiểu Thử → Lập Thu)
  });

  it('rejects invalid casting date-times', () => {
    expect(parseLocalDateTime('2026-02-30T10:00:00')).toBeNull();
    expect(parseLocalDateTime('2026-12-19T24:00:00')).toBeNull();
    expect(parseLocalDateTime('19/12/2026 16:49')).toBeNull();
    expect(() => buildCalendarContext('abc')).toThrow();
  });

  it('default casting date-time is the current Vietnam time', () => {
    expect(defaultCastingDateTime(Date.parse('2026-12-19T17:30:05Z'))).toEqual({ date: '2026-12-20', time: '00:30:05' });
  });
});

describe('Test 2 – end-to-end fixture 2 4 1 3 7 8', () => {
  const r = calculateMaiHoa(FIXTURE);
  const rows = r.sixLines.rows;
  const cc = (l: { stem: string; branch: string }) => `${l.stem} ${l.branch}`;

  it('sums and hexagrams', () => {
    expect(r.ruleVersion).toBe(RULE_VERSION);
    expect(r.methodCode).toBe('MAI_HOA_6_NUMBERS');
    expect(r.sums).toEqual({ upper: 7, lower: 18, total: 25 });
    expect(r.movingLine).toBe(1);
    expect([r.main.number, r.mutual.number, r.changed.number]).toEqual([41, 24, 4]);
    expect([r.main.palace.palace, r.mutual.palace.palace, r.changed.palace.palace]).toEqual(['Cấn', 'Khôn', 'Ly']);
  });

  it('Lục Hào table (hào 1 → 6)', () => {
    expect(rows.map((x) => cc(x.main))).toEqual(['Đinh Tỵ', 'Đinh Mão', 'Đinh Sửu', 'Bính Tuất', 'Bính Tý', 'Bính Dần']);
    expect(rows.map((x) => x.main.kinship)).toEqual(['Phụ Mẫu', 'Quan Quỷ', 'Huynh Đệ', 'Huynh Đệ', 'Thê Tài', 'Quan Quỷ']);
    expect(rows.map((x) => cc(x.changed))).toEqual(['Mậu Dần', 'Mậu Thìn', 'Mậu Ngọ', 'Bính Tuất', 'Bính Tý', 'Bính Dần']);
    expect(rows.map((x) => x.changed.kinship)).toEqual(['Quan Quỷ', 'Huynh Đệ', 'Phụ Mẫu', 'Huynh Đệ', 'Thê Tài', 'Quan Quỷ']);
    expect(rows.map((x) => x.beast)).toEqual(['Chu Tước', 'Câu Trần', 'Đằng Xà', 'Bạch Hổ', 'Huyền Vũ', 'Thanh Long']);
    expect(rows.map((x) => x.isMoving)).toEqual([true, false, false, false, false, false]);
    expect(rows.find((x) => x.isShi)?.position).toBe(3);
    expect(rows.find((x) => x.isYing)?.position).toBe(6);
  });

  it('Phục thần, Quái thân, Tuần Không', () => {
    expect(r.sixLines.hiddenSpirits.map((s) => [s.position, s.kinship, s.branch, s.source])).toEqual([[3, 'Tử Tôn', 'Thân', 'Thuần Cấn']]);
    expect(rows[2].hidden).toMatchObject({ kinship: 'Tử Tôn', branch: 'Thân', element: 'Kim' });
    expect(r.sixLines.quaiThan).toMatchObject({ branch: 'Thân', present: false, label: 'Quái thân: Thân (Bất hiện)' });
    expect(rows.filter((x) => x.main.isVoid).map((x) => x.position)).toEqual([4]);
    expect(rows.filter((x) => x.changed.isVoid).map((x) => x.position)).toEqual([4]);
  });

  it('Vượng suy by Nguyệt kiến Tý–Thủy', () => {
    const byElement = Object.fromEntries(rows.flatMap((x) => [x.main, x.changed]).map((l) => [l.element, l.strength]));
    expect(byElement).toMatchObject({ Thủy: 'Vượng', Mộc: 'Tướng', Thổ: 'Tù', Hỏa: 'Tử' });
    expect(strengthOf('Kim', BRANCH_ELEMENT['Tý'])).toBe('Hưu');
  });

  it('thần sát marks', () => {
    expect(r.sixLines.shenSha).toEqual({ loc: 'Ngọ', ma: 'Tỵ', daoHoa: 'Tý', quyNhan: ['Hợi', 'Dậu'] });
    expect(rows.map((x) => x.main.marks)).toEqual([['M'], [], [], [], ['Đ'], []]);
    expect(rows.map((x) => x.changed.marks)).toEqual([[], [], ['L'], [], ['Đ'], []]);
  });

  it('changing name, birth date, question or time keeps the hexagrams', () => {
    const other = calculateMaiHoa({ numbers: FIXTURE.numbers, castingLocalDateTime: '2027-03-01T08:00:00' });
    expect([other.main.number, other.mutual.number, other.changed.number, other.movingLine]).toEqual([41, 24, 4, 1]);
    const withProfile = calculateMaiHoa({ ...FIXTURE, personName: 'A', question: 'B', birthDate: '1990-01-01' } as never);
    expect(withProfile).toEqual(r);
  });

  it('is deterministic and JSON-serialisable', () => {
    expect(JSON.parse(JSON.stringify(calculateMaiHoa(FIXTURE)))).toEqual(r);
  });
});

describe('input validation', () => {
  it('collects clear errors', () => {
    expect(validateMaiHoaInput(FIXTURE)).toEqual([]);
    expect(validateMaiHoaInput({ ...FIXTURE, numbers: [1, 2, 3] })).toHaveLength(1);
    expect(validateMaiHoaInput({ ...FIXTURE, castingLocalDateTime: '2026-13-01T00:00:00' })).toEqual(['Ngày giờ lập quẻ không hợp lệ.']);
    expect(validateMaiHoaInput({ ...FIXTURE, birthDate: '2026-02-30' })).toEqual(['Ngày sinh không hợp lệ.']);
    expect(validateMaiHoaInput({ ...FIXTURE, birthDate: '2027-01-01' })).toEqual(['Ngày sinh không được sau ngày xem.']);
    expect(validateMaiHoaInput({ ...FIXTURE, question: 'x'.repeat(2001) })).toHaveLength(1);
  });

  it('lunar birth dates with leap months', () => {
    expect(validateBirthDate('2025-06-15', 'lunar', true)).toBeNull();
    expect(validateBirthDate('2025-05-15', 'lunar', true)).toMatch(/không hợp lệ/);
    expect(validateBirthDate('1990-01-01', 'solar', true)).toMatch(/Tháng nhuận/);
    expect(validateBirthDate('', 'solar', false)).toBeNull();
  });
});
