import { describe, expect, it } from 'vitest';
import { defaultReviewDate, lunarToday } from './lunarToday';

describe('ngày xét hạn mặc định', () => {
  it('là hôm nay khi đang xem đúng tháng âm hiện tại, ngược lại là mùng 1', () => {
    const now = new Date(2026, 11, 30, 9);
    const { lYear, lMonth } = lunarToday(now);
    expect([lYear, lMonth]).toEqual([2026, 11]);
    expect(defaultReviewDate(2026, 11, now)).toBe('2026-12-30');
    expect(defaultReviewDate(2026, 10, now)).not.toBe('2026-12-30');
    expect(defaultReviewDate(2025, 11, now)).not.toBe('2026-12-30');
  });
  it('đầu năm dương trước Tết vẫn thuộc năm âm cũ', () => {
    const now = new Date(2027, 0, 5, 9);
    const { lYear, lMonth } = lunarToday(now);
    expect(lYear).toBe(2026);
    expect(defaultReviewDate(2026, lMonth, now)).toBe('2027-01-05');
  });
});
