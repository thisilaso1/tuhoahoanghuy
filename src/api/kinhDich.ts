// Lịch sử gieo quẻ Mai Hoa của tài khoản: server tự tính lại quẻ từ đầu vào và lưu bản tính gốc.
import type { BirthCalendarType, MaiHoaCalculation, MaiHoaInput } from '../domain/maiHoa';

export interface CastingRecordSummary {
  id: string;
  personName: string;
  birthDate: string;
  birthCalendarType: BirthCalendarType;
  birthIsLeapMonth: boolean;
  question: string;
  castingAtUtc: string;
  castingTimezone: string;
  castingLocalDateTime: string;
  inputNumbers: number[];
  methodCode: string;
  mainHexagramId: number;
  mutualHexagramId: number;
  changedHexagramId: number;
  movingLine: number;
  mainHexagramName: string;
  changedHexagramName: string;
  ruleVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface CastingRecord extends CastingRecordSummary {
  calendarSnapshot: MaiHoaCalculation['calendar'];
  calculationSnapshot: MaiHoaCalculation;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init.body ? { 'Content-Type': 'application/json', ...(init.headers ?? {}) } : init.headers,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(response.status === 401 ? 'Vui lòng đăng nhập để lưu lịch sử gieo quẻ.' : data?.message ?? 'Không lưu được quẻ. Vui lòng thử lại.');
  }
  return data as T;
}

const BASE = '/api/auth/kinh-dich/castings';

/** Gửi đầu vào (không gửi kết quả); server tự tính và lưu cho người dùng đã đăng nhập. */
export const createCasting = (input: MaiHoaInput) => call<CastingRecord>(BASE, { method: 'POST', body: JSON.stringify(input) });
export const listCastings = (q = '') =>
  call<{ items: CastingRecordSummary[] }>(BASE + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '')).then((r) => r.items);
export const getCasting = (id: string) => call<CastingRecord>(`${BASE}/${id}`);
export const deleteCasting = (id: string) => call<{ deleted: string }>(`${BASE}/${id}`, { method: 'DELETE' });
