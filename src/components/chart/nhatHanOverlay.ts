import type { TransformationType } from '../../domain/types';

/** Lớp phủ lên lá số khi chọn một ngày Nhật hạn: cung Nhật hạn phi khí sang cung nào, cung đó thành khí gì. */
export interface NhatHanOverlay {
  dayPalace: number;
  label: string; // ví dụ "Nhật hạn 26/11 âm"
  lines: {
    from: number; to: number; type: TransformationType; star: string;
    phatTuong: boolean; // cung nhận có Hóa làm thể (Sinh niên / Đại vận / Lưu niên / Nguyệt hạn) → phát tượng
    result: string; // khí tại cung nhận, ví dụ "A + D(LN)"
  }[];
}
