import type { TransformationType } from '../../domain/types';

/** Lớp phủ lên lá số khi chọn một ngày ở tab Nhật hạn di khí. */
export interface NhatHanOverlay {
  dayPalace: number;
  label: string; // ví dụ "Nhật hạn 26/11 âm"
  flights: { to: number; type: TransformationType; star: string; phatTuong: boolean }[];
}
