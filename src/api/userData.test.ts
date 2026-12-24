import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultPrediction, ensureSavedChart, listLimitEvents, saveBirthInput, saveLimitDays, type SavedChart } from './userData';
import { draftToBirthInput } from '../components/views/SavedChartsPanel';
import { calculateDailyLimits } from '../domain/dailyLimits';
import { generateNatalChart } from '../domain/tuViEngine';
import { limitRowForDate } from '../components/views/LimitCalendarView';

const birth = { name: 'Canh Thìn', date: '2000-09-25', time: '10:20', gender: 'Nam' as const, calendar: 'solar' as const, forecastYear: 2026 };
const chart = generateNatalChart(birth);
const saved: SavedChart = { id: 'c1', name: 'Canh Thìn', school: 'kham_thien', birthInput: { ...birth, isLeapMonth: false },
  createdAt: '', updatedAt: '' };

function mockFetch(responses: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift()!;
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  }));
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('Lá số và ngày ứng hạn lưu trên máy chủ', () => {
  it('dùng lại lá số đã lưu khi trùng tên và ngày giờ sinh, nếu chưa có thì tạo mới', async () => {
    let calls = mockFetch([{ body: { items: [saved] } }]);
    expect((await ensureSavedChart(chart, 'kham_thien')).id).toBe('c1');
    expect(calls).toHaveLength(1);
    calls = mockFetch([{ body: { items: [{ ...saved, birthInput: { ...saved.birthInput, time: '11:00' } }] } }, { status: 201, body: { ...saved, id: 'c2' } }]);
    expect((await ensureSavedChart(chart, 'kham_thien')).id).toBe('c2');
    expect(calls[1].init?.method).toBe('POST');
    expect(JSON.parse(String(calls[1].init?.body))).toMatchObject({ name: 'Canh Thìn', school: 'kham_thien', birthInput: { date: '2000-09-25', time: '10:20' } });
  });

  it('lưu nhiều ngày một lần kèm bản chụp Tứ Hóa và lọc lịch theo tháng/cung', async () => {
    const rows = calculateDailyLimits(chart, 2026, 1).rows.slice(0, 3);
    const calls = mockFetch([{ status: 201, body: { items: [] } }, { body: { items: [] } }]);
    await saveLimitDays('c1', rows, defaultPrediction, 'ghi chú');
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body.chartId).toBe('c1');
    expect(body.events).toHaveLength(3);
    expect(body.events[0]).toMatchObject({ lunarDate: { day: 1, month: 1, year: 2026 }, solarDate: rows[0].solarDate,
      palaceName: rows[0].palaceName, note: 'ghi chú', snapshot: { counts: rows[0].counts, combinations: rows[0].combinations } });
    expect(body.events[0].snapshot.transformations).toHaveLength(rows[0].transformations.length);
    await listLimitEvents({ month: '2026-02', palace: 'Phu Thê' });
    expect(calls[1].url).toBe('/api/auth/limit-events?month=2026-02&palace=Phu+Th%C3%AA');
  });

  it('câu dự đoán mặc định chỉ tóm tắt số hóa và tổ hợp', () => {
    const row = calculateDailyLimits(chart, 2026, 1).rows[0];
    const text = defaultPrediction({ ...row, counts: { Lộc: 2, Quyền: 0, Khoa: 0, Kỵ: 1 }, combinations: ['Song Lộc', 'Lộc Kỵ đồng cung'] });
    expect(text).toBe(`Nhật hạn tại ${row.palaceName}: 2 Lộc, 1 Kỵ (Song Lộc, Lộc Kỵ đồng cung).`);
  });

  it('lịch tính Nhật hạn của một ngày dương đúng bằng bảng Nhật hạn của tháng âm', () => {
    const rows = calculateDailyLimits(chart, 2026, 1).rows;
    const row = limitRowForDate(saved, rows[9].solarDate);
    expect(row).toEqual(rows[9]);
  });

  it('lưu lá số của người khác từ thông tin nhập tay, kể cả âm lịch ngày 30 và tháng nhuận, không lưu trùng', async () => {
    const draft = { name: ' Lê Thị Hoa ', gender: 'Nữ' as const, calendar: 'lunar' as const, day: '30', month: '4', year: '2020',
      time: '07:15', isLeapMonth: true, school: 'kham_thien' as const };
    const input = draftToBirthInput(draft);
    expect(input).toMatchObject({ name: 'Lê Thị Hoa', date: '2020-04-30', calendar: 'lunar', isLeapMonth: true, time: '07:15', gender: 'Nữ' });
    expect(draftToBirthInput({ ...draft, calendar: 'solar' }).isLeapMonth).toBe(false);
    expect(() => draftToBirthInput({ ...draft, name: '' })).toThrow('Nhập họ tên.');
    expect(() => draftToBirthInput({ ...draft, day: '31' })).toThrow(/Ngày sinh không hợp lệ/);
    expect(() => draftToBirthInput({ ...draft, time: '7h' })).toThrow(/HH:mm/);
    const existing = { ...saved, id: 'h1', name: 'Lê Thị Hoa', birthInput: { ...input } };
    let calls = mockFetch([{ body: { items: [existing] } }]);
    expect((await saveBirthInput(input.name, input, 'kham_thien')).id).toBe('h1');
    expect(calls).toHaveLength(1);
    calls = mockFetch([{ body: { items: [existing] } }, { status: 201, body: { ...existing, id: 'h2' } }]);
    expect((await saveBirthInput(input.name, { ...input, isLeapMonth: false }, 'kham_thien')).id).toBe('h2');
    expect(JSON.parse(String(calls[1].init?.body)).birthInput).toMatchObject({ calendar: 'lunar', isLeapMonth: false, date: '2020-04-30' });
  });
});

describe('Liên kết trang Nhật hạn mở tab mới', () => {
  it('giữ đủ thông tin lá số và tháng xem để mở lại đúng bảng', async () => {
    const { buildNhatHanUrl, parseNhatHanParams } = await import('../components/views/NhatHanView');
    const url = buildNhatHanUrl(chart, 2026, 11, 'tieu_han');
    expect(url.startsWith('/nhat-han?')).toBe(true);
    const params = parseNhatHanParams(url.slice(url.indexOf('?')))!;
    expect(params).toMatchObject({ year: 2026, month: 11, method: 'tieu_han',
      birth: { name: 'Canh Thìn', date: '2000-09-25', time: '10:20', gender: 'Nam', calendar: 'solar' } });
    expect(parseNhatHanParams('?date=2000-09-25&time=10:20&gender=Nam&year=2026&month=13')).toBeNull();
    expect(generateNatalChart(params.birth).palaces.map((p) => p.name)).toEqual(chart.palaces.map((p) => p.name));
  });
});
