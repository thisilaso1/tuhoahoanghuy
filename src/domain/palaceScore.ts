import { calculateAllFlyingTransformations } from './tuHoaEngine';
import type { NatalChart, TransformationType } from './types';

// Bảng tổng hợp điểm Phi Hóa theo cung.
//
// Thành phần tính điểm được đặt tên biến A, B, C… Tự Hóa của cung được lấy từ dữ liệu Phi Hóa sẵn có
// (calculateAllFlyingTransformations), không tính lại:
//   Tự Hóa ly tâm  – Can của chính cung hóa sao trong cung: khí thoát ra ngoài -> mặc định trừ.
//   Tự Hóa hướng tâm – Can cung đối chiếu hóa sao vào cung: khí được bổ sung -> mặc định cộng.
// Người dùng đổi được dấu và trọng số; mỗi Tự Hóa chỉ được đưa vào một lần.

export type ScoreSign = 1 | -1;
export type SelfTransformationMode = 'ly_tam' | 'huong_tam';

export interface SelfTransformationInfo {
  key: string; // mode:sourcePalaceIndex:type:star — used to avoid counting the same Tự Hóa twice
  mode: SelfTransformationMode;
  type: TransformationType;
  star: string;
  sourcePalaceIndex: number;
  sourcePalaceName: string;
}

export interface ScoreComponent {
  key: string; // A, B, C… (AA, AB… after Z)
  name: string;
  note: string;
  value: number;
  sign: ScoreSign;
  weight: number;
  source: 'manual' | 'tu_hoa';
  tuHoa?: SelfTransformationInfo;
}

export interface ScoreSummary {
  formula: string; // "Quan Lộc = A + B + C − D"
  numeric: string; // "Quan Lộc = 3 + 2 + 1 − 2 = 4 điểm"
  total: number;
}

/** A, B, …, Z, AA, AB, … */
export function variableName(index: number): string {
  let name = '';
  let n = index;
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}

/** Renames components A, B, C… in their current order. */
export const relabel = (components: ScoreComponent[]): ScoreComponent[] =>
  components.map((component, index) => ({ ...component, key: variableName(index) }));

/** Tự Hóa of a palace from the existing Phi Hóa edges: ly tâm (own stem) and hướng tâm (from the opposite palace). */
export function detectSelfTransformations(chart: NatalChart, palaceIndex: number): SelfTransformationInfo[] {
  const opposite = (palaceIndex + 6) % 12;
  return calculateAllFlyingTransformations(chart, 'kham_thien')
    .filter((edge) => edge.targetPalaceIndex === palaceIndex
      && ((edge.mode === 'ly_tam' && edge.sourcePalaceIndex === palaceIndex)
        || (edge.mode === 'huong_tam' && edge.sourcePalaceIndex === opposite)))
    .map((edge) => ({
      key: `${edge.mode}:${edge.sourcePalaceIndex}:${edge.type}:${edge.star}`,
      mode: edge.mode as SelfTransformationMode,
      type: edge.type,
      star: edge.star,
      sourcePalaceIndex: edge.sourcePalaceIndex,
      sourcePalaceName: edge.sourcePalaceName,
    }));
}

/** Adds the palace's Tự Hóa as components (thoát khí trừ, bổ sung khí cộng), skipping any already present. */
export function addSelfTransformations(components: ScoreComponent[], detected: SelfTransformationInfo[]): ScoreComponent[] {
  const present = new Set(components.map((component) => component.tuHoa?.key).filter(Boolean));
  const added = detected.filter((item) => !present.has(item.key)).map((item): ScoreComponent => ({
    key: '',
    name: `Tự Hóa ${item.type} ${item.mode === 'ly_tam' ? 'ly tâm' : 'hướng tâm'} · ${item.star}`,
    note: item.mode === 'ly_tam'
      ? `Can cung tự hóa ${item.type} (${item.star}) trong cung: khí thoát ra ngoài`
      : `Can cung ${item.sourcePalaceName} (đối cung) hóa ${item.type} (${item.star}) vào cung: khí được bổ sung`,
    value: 1,
    sign: item.mode === 'ly_tam' ? -1 : 1,
    weight: 1,
    source: 'tu_hoa',
    tuHoa: item,
  }));
  return relabel([...components, ...added]);
}

const formatNumber = (value: number) => {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace('-', '−');
};

/** Effective value of a component: value × weight (the sign is written in the formula). */
export const effectiveValue = (component: ScoreComponent) => component.value * component.weight;

/** "Quan Lộc = A + B + C − D" and "Quan Lộc = 3 + 2 + 1 − 2 = 4 điểm". */
export function summarizeScore(palaceName: string, components: ScoreComponent[]): ScoreSummary {
  if (!components.length) return { formula: `${palaceName} = 0`, numeric: `${palaceName} = 0 điểm`, total: 0 };
  const term = (text: string, sign: ScoreSign, first: boolean) => (first ? (sign < 0 ? '−' : '') : sign < 0 ? ' − ' : ' + ') + text;
  const total = Math.round(components.reduce((sum, c) => sum + c.sign * effectiveValue(c), 0) * 100) / 100;
  const letters = components.map((c, index) => term(c.key, c.sign, index === 0)).join('');
  const numbers = components.map((c, index) => term(formatNumber(Math.abs(effectiveValue(c))), c.sign, index === 0)).join('');
  return { formula: `${palaceName} = ${letters}`, numeric: `${palaceName} = ${numbers} = ${formatNumber(total)} điểm`, total };
}
