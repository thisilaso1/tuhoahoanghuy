import { calculateDailyLimits, collectLayeredTransformations, type DailyLimitRow, type TransformationLayer } from './dailyLimits';
import { calculateAnnualLimitState, type MonthlyLimitMethod } from './annualLimits';
import { calculateAllFlyingTransformations } from './tuHoaEngine';
import type { NatalChart, TransformationType } from './types';
import { variableName } from './palaceScore';

// Tự động phát hiện quan hệ bình hoành giữa 12 cung.
//
// Mỗi cung có một biểu thức đại số dựng từ dữ liệu Hóa sẵn có (không tính lại):
//   + Sinh Hóa / Hóa Đại hạn / Lưu niên / Nguyệt hạn rơi vào cung      (collectLayeredTransformations)
//   + Phi Hóa từ cung khác nhập vào cung                               (calculateAllFlyingTransformations)
//   − Phi Hóa của cung xuất sang cung khác (khí xuất)                  (cùng cạnh Phi Hóa, tùy chọn)
//   − Tự Hóa ly tâm của cung (khí thoát)
// Biến A, B, C… = một thành phần cùng bản chất và cùng nguồn gốc (lớp, nguồn phát, loại Hóa, sao); một cạnh
// Phi Hóa là cùng một biến ở cung nhận (+) và cung phát (−).
// Biểu thức được chuẩn hóa như đa tập có dấu (giao hoán, triệt tiêu A − A) để so sánh không phụ thuộc thứ tự.
// Tương đương đã xác lập: các biến cùng loại Hóa trên cùng một sao (khác nguồn) là tương đương, nên
// A + B = C + D khi A ≡ C và B ≡ D. Nếu có trọng số, hai vế cùng điểm được ghi nhận là cân bằng theo điểm.

export type TermLayer = TransformationLayer | 'PHI_HOA' | 'TU_HOA';
export const TERM_LAYER_LABELS: Record<TermLayer, string> = {
  NGUYEN_CUC: 'Sinh Hóa', DAI_HAN: 'Đại hạn', LUU_NIEN: 'Lưu niên', NGUYET_HAN: 'Nguyệt hạn',
  PHI_HOA: 'Phi Hóa', TU_HOA: 'Tự Hóa ly tâm',
};

export interface BinhHoanhVariable {
  name: string; // A, B, C…
  id: string; // layer:source:type:star
  layer: TermLayer;
  type: TransformationType;
  star: string;
  sourcePalaceIndex: number | null; // Phi Hóa / Tự Hóa / Đại hạn: palace whose stem emits
  targetPalaceIndex: number;
  nature: string; // type:star — variables with the same nature are equivalent
  description: string;
}

export interface Term { variable: string; sign: 1 | -1 }

export interface PalaceExpression {
  palaceIndex: number;
  palaceName: string;
  terms: Term[]; // after cancelling A − A
  text: string; // "A + B − C"
  strictKey: string;
  natureKey: string;
  value: number | null; // Σ sign × weight when every variable of the expression has a weight
}

export type RelationKind = 'dong_nhat' | 'tuong_duong' | 'can_bang_diem';
export const RELATION_LABELS: Record<RelationKind, string> = {
  dong_nhat: 'Đồng nhất (cùng biến)', tuong_duong: 'Tương đương (biến cùng bản chất)', can_bang_diem: 'Cân bằng theo điểm',
};

export interface BinhHoanhRelation {
  kind: RelationKind;
  left: number; // palace index
  right: number;
  equivalences: Array<[string, string]>; // variable pairs used (tương đương)
}

export interface BinhHoanhResult {
  lunarYear: number;
  lunarMonth: number;
  variables: BinhHoanhVariable[];
  expressions: PalaceExpression[];
  relations: BinhHoanhRelation[];
}

export type NatureLevel = 'type_star' | 'type';
export const NATURE_LABELS: Record<NatureLevel, string> = {
  type_star: 'Cùng loại Hóa trên cùng sao', type: 'Cùng loại Hóa (Lộc / Quyền / Khoa / Kỵ)',
};

export interface BinhHoanhOptions {
  outgoingIsMinus?: boolean; // Phi Hóa xuất tính là trừ ở cung phát (mặc định có)
  includeMonth?: boolean; // tháng nhuận chưa có quy tắc Nguyệt hạn: bỏ lớp Nguyệt hạn
  layers?: TransformationLayer[]; // lớp Hóa theo thời gian được đưa vào (mặc định cả bốn)
  natureLevel?: NatureLevel; // mức "cùng bản chất" cho quan hệ tương đương
  weights?: Record<string, number>; // by variable id
  monthlyMethod?: MonthlyLimitMethod; // cách an cung Nguyệt hạn (can cung đó cho lớp Nguyệt hạn)
}

const signText = (sign: 1 | -1, first: boolean) => (first ? (sign < 0 ? '−' : '') : sign < 0 ? ' − ' : ' + ');

/** Cancels opposite occurrences and sorts: a commutative normal form of signed terms. */
export function normalizeTerms(terms: Array<{ key: string; sign: 1 | -1 }>): Array<{ key: string; sign: 1 | -1 }> {
  const counts = new Map<string, number>();
  for (const term of terms) counts.set(term.key, (counts.get(term.key) ?? 0) + term.sign);
  const result: Array<{ key: string; sign: 1 | -1 }> = [];
  for (const [key, count] of [...counts.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    for (let i = 0; i < Math.abs(count); i++) result.push({ key, sign: count > 0 ? 1 : -1 });
  }
  return result;
}

export const normalKey = (terms: Array<{ key: string; sign: 1 | -1 }>) =>
  normalizeTerms(terms).map(({ key, sign }) => (sign > 0 ? '+' : '-') + key).join(' ');

/** Builds the 12 palace expressions and finds the bình hoành relations between them. */
export function analyzeBinhHoanh(chart: NatalChart, lunarYear: number, lunarMonth: number, options: BinhHoanhOptions = {}): BinhHoanhResult {
  const { outgoingIsMinus = true, includeMonth = true, weights = {}, natureLevel = 'type_star',
    layers: chosenLayers = ['NGUYEN_CUC', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN'], monthlyMethod = 'tieu_han' } = options;
  const natureOf = (type: TransformationType, star: string) => (natureLevel === 'type' ? type : `${type}:${star}`);
  const palaceName = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? String(index);
  const byId = new Map<string, Omit<BinhHoanhVariable, 'name'>>();
  const occurrences: Array<{ palace: number; id: string; sign: 1 | -1 }> = [];
  const add = (variable: Omit<BinhHoanhVariable, 'name'>, palace: number, sign: 1 | -1) => {
    if (!byId.has(variable.id)) byId.set(variable.id, variable);
    occurrences.push({ palace, id: variable.id, sign });
  };

  const { layers, decadePalaceIndex } = collectLayeredTransformations(chart, lunarYear, lunarMonth, monthlyMethod);
  for (const item of layers) {
    if ((item.layer === 'NGUYET_HAN' && !includeMonth) || !chosenLayers.includes(item.layer)) continue;
    const source = item.layer === 'DAI_HAN' ? decadePalaceIndex : null;
    add({
      id: `${item.layer}:${source ?? '-'}:${item.type}:${item.star}`, layer: item.layer, type: item.type, star: item.star,
      sourcePalaceIndex: source, targetPalaceIndex: item.palaceIndex, nature: natureOf(item.type, item.star),
      description: `${TERM_LAYER_LABELS[item.layer]} Hóa ${item.type} (${item.star}) nhập ${palaceName(item.palaceIndex)}`,
    }, item.palaceIndex, 1);
  }
  for (const edge of calculateAllFlyingTransformations(chart, 'kham_thien')) {
    if (edge.mode === 'ly_tam') {
      add({
        id: `TU_HOA:${edge.sourcePalaceIndex}:${edge.type}:${edge.star}`, layer: 'TU_HOA', type: edge.type, star: edge.star,
        sourcePalaceIndex: edge.sourcePalaceIndex, targetPalaceIndex: edge.targetPalaceIndex, nature: natureOf(edge.type, edge.star),
        description: `Tự Hóa ly tâm: can ${edge.sourceStem} cung ${edge.sourcePalaceName} tự hóa ${edge.type} (${edge.star}), khí thoát`,
      }, edge.sourcePalaceIndex, -1);
      continue;
    }
    const variable = {
      id: `PHI_HOA:${edge.sourcePalaceIndex}:${edge.type}:${edge.star}`, layer: 'PHI_HOA' as const, type: edge.type, star: edge.star,
      sourcePalaceIndex: edge.sourcePalaceIndex, targetPalaceIndex: edge.targetPalaceIndex, nature: natureOf(edge.type, edge.star),
      description: `Phi Hóa: can ${edge.sourceStem} cung ${edge.sourcePalaceName} hóa ${edge.type} (${edge.star}) nhập ${edge.targetPalaceName}`
        + (edge.mode === 'huong_tam' ? ' (hướng tâm, đối cung)' : ''),
    };
    add(variable, edge.targetPalaceIndex, 1);
    if (outgoingIsMinus) add(variable, edge.sourcePalaceIndex, -1);
  }

  // Letters in a stable order: by layer, then source, type and star.
  const layerOrder: TermLayer[] = ['NGUYEN_CUC', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN', 'PHI_HOA', 'TU_HOA'];
  const variables = [...byId.values()]
    .sort((a, b) => layerOrder.indexOf(a.layer) - layerOrder.indexOf(b.layer) || a.id.localeCompare(b.id))
    .map((variable, index) => ({ ...variable, name: variableName(index) }));
  const nameOf = new Map(variables.map((v) => [v.id, v]));

  const expressions: PalaceExpression[] = chart.palaces.slice().sort((a, b) => a.index - b.index).map((palace) => {
    const raw = occurrences.filter((o) => o.palace === palace.index).map((o) => ({ key: nameOf.get(o.id)!.name, sign: o.sign }));
    const terms = normalizeTerms(raw).map(({ key, sign }) => ({ variable: key, sign }));
    const variableOf = (name: string) => variables.find((v) => v.name === name)!;
    const valued = terms.every((t) => weights[variableOf(t.variable).id] !== undefined);
    return {
      palaceIndex: palace.index,
      palaceName: palace.name,
      terms,
      text: terms.length ? terms.map((t, i) => signText(t.sign, i === 0) + t.variable).join('') : '0',
      strictKey: normalKey(terms.map((t) => ({ key: t.variable, sign: t.sign }))),
      natureKey: normalKey(terms.map((t) => ({ key: variableOf(t.variable).nature, sign: t.sign }))),
      value: terms.length && valued
        ? Math.round(terms.reduce((sum, t) => sum + t.sign * weights[variableOf(t.variable).id], 0) * 100) / 100 : null,
    };
  });

  const relations: BinhHoanhRelation[] = [];
  const related = new Set<string>();
  const pairKey = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
  const nonEmpty = expressions.filter((e) => e.terms.length);
  for (let i = 0; i < nonEmpty.length; i++) {
    for (let j = i + 1; j < nonEmpty.length; j++) {
      const [left, right] = [nonEmpty[i], nonEmpty[j]];
      const key = pairKey(left.palaceIndex, right.palaceIndex);
      if (left.strictKey === right.strictKey) {
        relations.push({ kind: 'dong_nhat', left: left.palaceIndex, right: right.palaceIndex, equivalences: [] });
        related.add(key);
      } else if (left.natureKey === right.natureKey) {
        relations.push({ kind: 'tuong_duong', left: left.palaceIndex, right: right.palaceIndex,
          equivalences: matchEquivalent(left.terms, right.terms, variables) });
        related.add(key);
      }
    }
  }
  for (let i = 0; i < nonEmpty.length; i++) {
    for (let j = i + 1; j < nonEmpty.length; j++) {
      const [left, right] = [nonEmpty[i], nonEmpty[j]];
      if (left.value === null || right.value === null || related.has(pairKey(left.palaceIndex, right.palaceIndex))) continue;
      if (Math.abs(left.value - right.value) < 1e-9) {
        relations.push({ kind: 'can_bang_diem', left: left.palaceIndex, right: right.palaceIndex, equivalences: [] });
      }
    }
  }
  return { lunarYear, lunarMonth, variables, expressions, relations };
}

/** Pairs each variable of the left side with an equivalent (same nature, same sign) variable of the right side. */
function matchEquivalent(left: Term[], right: Term[], variables: BinhHoanhVariable[]): Array<[string, string]> {
  const nature = (name: string) => variables.find((v) => v.name === name)!.nature;
  const pool = right.map((t) => ({ ...t, used: false }));
  const pairs: Array<[string, string]> = [];
  for (const term of left) {
    const match = pool.find((t) => !t.used && t.sign === term.sign && nature(t.variable) === nature(term.variable));
    if (match) {
      match.used = true;
      if (match.variable !== term.variable) pairs.push([term.variable, match.variable]);
    }
  }
  return pairs;
}

// ─── Bình hoành theo Tứ Hóa A / B / C / D ─────────────────────────────────────────────────────────────
// A = Hóa Lộc, B = Hóa Quyền, C = Hóa Khoa, D = Hóa Kỵ (như chú thích trên lá số).
// Phần nội tại của một cung: Sinh Hóa (và các lớp Đại hạn / Lưu niên / Nguyệt hạn nếu bật) rơi vào cung
// cùng Tự Hóa ly tâm của cung. Với hai cung X, Y có Phi Hóa nối nhau, vế của Y gồm phần nội tại của Y và các
// Hóa X phi nhập Y (và ngược lại). Vế nào thiếu một Hóa thì dùng Phi Hóa xuất cùng loại của chính can cung
// đó sang cung khác để bổ khuyết; khi hai vế bằng nhau ta có bình hoành, ví dụ
// Phụ Mẫu: A + B + D = Tật Ách: A + B + D (B do Tật Ách can Đinh phi Quyền Thiên Đồng sang Huynh Đệ).

export const HOA_LETTERS: Record<TransformationType, string> = { Lộc: 'A', Quyền: 'B', Khoa: 'C', Kỵ: 'D' };
const LETTER_ORDER: TransformationType[] = ['Lộc', 'Quyền', 'Khoa', 'Kỵ'];

export type HoaOrigin = 'SINH_HOA' | 'DAI_HAN' | 'LUU_NIEN' | 'NGUYET_HAN' | 'TU_HOA' | 'PHI_NHAP' | 'PHI_XUAT' | 'DI_KHI';
export const HOA_ORIGIN_LABELS: Record<HoaOrigin, string> = {
  SINH_HOA: 'Sinh Hóa', DAI_HAN: 'Hóa Đại hạn', LUU_NIEN: 'Hóa Lưu niên', NGUYET_HAN: 'Hóa Nguyệt hạn',
  TU_HOA: 'Tự Hóa', PHI_NHAP: 'Phi Hóa nhập', PHI_XUAT: 'Phi Hóa xuất (bổ khuyết)', DI_KHI: 'Di khí nhập',
};

export interface HoaTerm {
  letter: string;
  type: TransformationType;
  star: string;
  origin: HoaOrigin;
  fromPalaceIndex: number | null;
  toPalaceIndex: number | null;
  description: string;
}

export interface TuHoaBalance {
  left: number;
  right: number;
  leftTerms: HoaTerm[];
  rightTerms: HoaTerm[];
  text: string; // "A + B + D"
  completed: boolean; // có dùng Phi Hóa xuất để bổ khuyết
}

const LAYER_ORIGIN: Record<TransformationLayer, HoaOrigin> = {
  NGUYEN_CUC: 'SINH_HOA', DAI_HAN: 'DAI_HAN', LUU_NIEN: 'LUU_NIEN', NGUYET_HAN: 'NGUYET_HAN',
};

const termsText = (terms: HoaTerm[]) => terms.map((t) => t.letter).join(' + ') || '0';
const sortTerms = (terms: HoaTerm[]) => terms.slice().sort((a, b) => LETTER_ORDER.indexOf(a.type) - LETTER_ORDER.indexOf(b.type));
const letterCounts = (terms: HoaTerm[]) => {
  const counts = { Lộc: 0, Quyền: 0, Khoa: 0, Kỵ: 0 } as Record<TransformationType, number>;
  for (const term of terms) counts[term.type] += 1;
  return counts;
};

/** Finds bình hoành between palaces with Tứ Hóa letters A/B/C/D, completing a side with its own Phi Hóa xuất. */
export function findTuHoaBalances(
  chart: NatalChart, lunarYear: number, lunarMonth: number,
  options: { layers?: TransformationLayer[]; includeMonth?: boolean; diKhi?: HoaTerm[]; monthlyMethod?: MonthlyLimitMethod } = {},
): TuHoaBalance[] {
  const { layers: chosen = ['NGUYEN_CUC'], includeMonth = true, diKhi = [], monthlyMethod = 'tieu_han' } = options;
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? String(index);
  const intrinsic = new Map<number, HoaTerm[]>(chart.palaces.map((p) => [p.index, []]));
  const { layers } = collectLayeredTransformations(chart, lunarYear, lunarMonth, monthlyMethod);
  for (const item of layers) {
    if (!chosen.includes(item.layer) || (item.layer === 'NGUYET_HAN' && !includeMonth)) continue;
    intrinsic.get(item.palaceIndex)!.push({ letter: HOA_LETTERS[item.type], type: item.type, star: item.star,
      origin: LAYER_ORIGIN[item.layer], fromPalaceIndex: null, toPalaceIndex: item.palaceIndex,
      description: `${HOA_ORIGIN_LABELS[LAYER_ORIGIN[item.layer]]} ${item.type} (${item.star}) tại ${name(item.palaceIndex)}` });
  }
  const edges = calculateAllFlyingTransformations(chart, 'kham_thien');
  for (const edge of edges.filter((e) => e.mode === 'ly_tam')) {
    intrinsic.get(edge.sourcePalaceIndex)!.push({ letter: HOA_LETTERS[edge.type], type: edge.type, star: edge.star, origin: 'TU_HOA',
      fromPalaceIndex: edge.sourcePalaceIndex, toPalaceIndex: edge.sourcePalaceIndex,
      description: `Tự Hóa: can ${edge.sourceStem} cung ${edge.sourcePalaceName} tự hóa ${edge.type} (${edge.star})` });
  }
  const outgoing = (palace: number) => edges.filter((e) => e.sourcePalaceIndex === palace && e.mode !== 'ly_tam');
  // Di khí nhập (xem collectDiKhi): cung nhận ghi thêm Hóa ấy.
  for (const term of diKhi) intrinsic.get(term.toPalaceIndex!)!.push(term);
  const alreadyIn = (palace: number, from: number, type: TransformationType) =>
    intrinsic.get(palace)!.some((t) => t.origin === 'DI_KHI' && t.fromPalaceIndex === from && t.type === type);
  const received = (from: number, to: number): HoaTerm[] => outgoing(from).filter((e) => e.targetPalaceIndex === to && !alreadyIn(to, from, e.type)).map((e) => ({
    letter: HOA_LETTERS[e.type], type: e.type, star: e.star, origin: 'PHI_NHAP' as const, fromPalaceIndex: from, toPalaceIndex: to,
    description: `Phi Hóa nhập: can ${e.sourceStem} cung ${e.sourcePalaceName} hóa ${e.type} (${e.star}) nhập ${e.targetPalaceName}` }));
  // Fill the missing letters of one side with its own Phi Hóa xuất of that type (to a palace other than the partner).
  const complete = (side: HoaTerm[], palace: number, partner: number, missing: Record<TransformationType, number>): HoaTerm[] | null => {
    const added: HoaTerm[] = [];
    for (const type of LETTER_ORDER) {
      if (!missing[type]) continue;
      if (missing[type] > 1) return null;
      const edge = outgoing(palace).find((e) => e.type === type && e.targetPalaceIndex !== partner);
      if (!edge) return null;
      added.push({ letter: HOA_LETTERS[type], type, star: edge.star, origin: 'PHI_XUAT', fromPalaceIndex: palace, toPalaceIndex: edge.targetPalaceIndex,
        description: `Phi Hóa xuất bổ khuyết: can ${edge.sourceStem} cung ${edge.sourcePalaceName} phi ${type} (${edge.star}) sang ${edge.targetPalaceName}` });
    }
    return [...side, ...added];
  };

  const results: TuHoaBalance[] = [];
  const seen = new Set<string>();
  for (const x of chart.palaces.map((p) => p.index)) {
    for (const y of chart.palaces.map((p) => p.index)) {
      if (x === y) continue;
      const link = received(x, y);
      if (!link.length) continue; // only palaces joined by a Phi Hóa from X into Y
      const leftBase = [...intrinsic.get(x)!, ...received(y, x)];
      const rightBase = [...intrinsic.get(y)!, ...link];
      if (!leftBase.length) continue;
      const [lc, rc] = [letterCounts(leftBase), letterCounts(rightBase)];
      const missingLeft = Object.fromEntries(LETTER_ORDER.map((t) => [t, Math.max(0, rc[t] - lc[t])])) as Record<TransformationType, number>;
      const missingRight = Object.fromEntries(LETTER_ORDER.map((t) => [t, Math.max(0, lc[t] - rc[t])])) as Record<TransformationType, number>;
      const left = complete(leftBase, x, y, missingLeft);
      const right = complete(rightBase, y, x, missingRight);
      if (!left || !right) continue;
      const leftTerms = sortTerms(left);
      const rightTerms = sortTerms(right);
      const key = [Math.min(x, y), Math.max(x, y), termsText(leftTerms)].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({ left: x, right: y, leftTerms, rightTerms, text: termsText(leftTerms),
        completed: [...left, ...right].some((t) => t.origin === 'PHI_XUAT') });
    }
  }
  return results;
}

// ─── Bình hoành tự nhiên ─────────────────────────────────────────────────────────────────────────────
// Cấu trúc gốc: chỉ Sinh Hóa + Tự Hóa + Phi Hóa của lá số. Mốc thời gian: mỗi năm âm lịch trong đời thêm Hóa
// Đại hạn và Lưu niên; ghi lại những năm xuất hiện quan hệ bình hoành chưa có trong cấu trúc gốc.

const balanceKey = (b: TuHoaBalance) => `${Math.min(b.left, b.right)}-${Math.max(b.left, b.right)}:${b.text}`;

export function findNaturalBalances(chart: NatalChart): TuHoaBalance[] {
  return findTuHoaBalances(chart, chart.lunarDate.year, chart.lunarDate.month, { layers: ['NGUYEN_CUC'] });
}

export interface BalanceMilestone {
  lunarYear: number;
  age: number;
  canChi: string;
  balances: TuHoaBalance[]; // relations that year which the natal structure does not have
}

export function balanceTimeline(
  chart: NatalChart, options: { fromAge?: number; toAge?: number; layers?: TransformationLayer[] } = {},
): BalanceMilestone[] {
  const { fromAge = 1, toAge = 100, layers = ['DAI_HAN', 'LUU_NIEN'] } = options;
  const natal = new Set(findNaturalBalances(chart).map(balanceKey));
  const stems = ['Canh', 'Tân', 'Nhâm', 'Quý', 'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ'];
  const branches = ['Thân', 'Dậu', 'Tuất', 'Hợi', 'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi'];
  const milestones: BalanceMilestone[] = [];
  for (let age = fromAge; age <= toAge; age++) {
    const lunarYear = chart.lunarDate.year + age - 1;
    if (lunarYear > 2199) break;
    const balances = findTuHoaBalances(chart, lunarYear, 1, { layers: ['NGUYEN_CUC', ...layers.filter((l) => l !== 'NGUYET_HAN')] })
      .filter((b) => !natal.has(balanceKey(b)));
    if (balances.length) {
      milestones.push({ lunarYear, age, canChi: `${stems[lunarYear % 10]} ${branches[lunarYear % 12]}`, balances });
    }
  }
  return milestones;
}

// ─── Bình hoành nhân tạo theo Nguyệt hạn ─────────────────────────────────────────────────────────────
// Chỉ xét trong tháng. Cung Nguyệt hạn M phi Hóa sang cung R: R nhận khí. Phần của R = Hóa nhận từ M + Hóa Lưu niên +
// Sinh Hóa tại R. Sau khi nhận khí, R phi khí đi: với mỗi cung P mà Can R phi Hóa sang, Hóa đó tính cho cả hai vế
// (R phát, P nhận). Vế P = Lưu niên + Sinh Hóa tại P + Hóa nhận từ R (và Hóa nhận từ M nếu P cũng được M phi vào).
// Hai vế cùng chữ A/B/C/D thì thành bình hoành nhân tạo. Ví dụ 25/09/2000 giờ Tỵ, tháng 11/2026: Quan Lộc (Nguyệt hạn,
// can Giáp) phi Lộc sang Tài Bạch; Tài Bạch có Kỵ Lưu niên; Tài Bạch can Mậu phi Khoa sang Huynh Đệ (Sinh Kỵ, Lưu niên
// Lộc): Tài Bạch A + C + D = Huynh Đệ A + C + D.

export interface ArtificialBalance {
  monthPalace: number;   // M: cung Nguyệt hạn
  receiver: number;      // R: cung nhận khí từ M
  partner: number;       // P: cung R phi khí sang
  received: HoaTerm[];   // Hóa R nhận từ M
  emitted: HoaTerm[];    // Hóa R phi sang P
  leftTerms: HoaTerm[];  // vế R
  rightTerms: HoaTerm[]; // vế P
  text: string;
}

export function monthLimitPalace(chart: NatalChart, lunarYear: number, lunarMonth: number, method: MonthlyLimitMethod = 'tieu_han') {
  return calculateAnnualLimitState(chart, lunarYear, lunarMonth, method).monthlyLimits[lunarMonth - 1].branchIndex;
}

export function findArtificialBalances(
  chart: NatalChart, lunarYear: number, lunarMonth: number, method: MonthlyLimitMethod = 'tieu_han',
): ArtificialBalance[] {
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? String(index);
  const month = monthLimitPalace(chart, lunarYear, lunarMonth, method);
  const base = new Map<number, HoaTerm[]>(chart.palaces.map((p) => [p.index, []]));
  for (const item of collectLayeredTransformations(chart, lunarYear, lunarMonth, method).layers) {
    if (item.layer !== 'NGUYEN_CUC' && item.layer !== 'LUU_NIEN') continue;
    const origin = LAYER_ORIGIN[item.layer];
    base.get(item.palaceIndex)!.push({ letter: HOA_LETTERS[item.type], type: item.type, star: item.star, origin,
      fromPalaceIndex: null, toPalaceIndex: item.palaceIndex, description: `${HOA_ORIGIN_LABELS[origin]} ${item.type} (${item.star}) tại ${name(item.palaceIndex)}` });
  }
  const edges = calculateAllFlyingTransformations(chart, 'kham_thien').filter((e) => e.mode !== 'ly_tam');
  const flown = (from: number, to: number, origin: 'PHI_NHAP' | 'PHI_XUAT'): HoaTerm[] => edges
    .filter((e) => e.sourcePalaceIndex === from && e.targetPalaceIndex === to).map((e) => ({
      letter: HOA_LETTERS[e.type], type: e.type, star: e.star, origin, fromPalaceIndex: from, toPalaceIndex: to,
      description: origin === 'PHI_NHAP'
        ? `Phi Hóa nhập: can ${e.sourceStem} cung ${e.sourcePalaceName}${from === month ? ' (Nguyệt hạn)' : ''} hóa ${e.type} (${e.star}) nhập ${e.targetPalaceName}`
        : `Phi Hóa xuất: can ${e.sourceStem} cung ${e.sourcePalaceName} phi ${e.type} (${e.star}) sang ${e.targetPalaceName}` }));

  const results: ArtificialBalance[] = [];
  const receivers = [...new Set(edges.filter((e) => e.sourcePalaceIndex === month && e.targetPalaceIndex !== month).map((e) => e.targetPalaceIndex))];
  for (const r of receivers) {
    const received = flown(month, r, 'PHI_NHAP');
    const targets = [...new Set(edges.filter((e) => e.sourcePalaceIndex === r && e.targetPalaceIndex !== r).map((e) => e.targetPalaceIndex))];
    for (const p of targets) {
      const emitted = flown(r, p, 'PHI_XUAT');
      const left = [...received, ...base.get(r)!, ...emitted];
      const right = [...base.get(p)!, ...flown(r, p, 'PHI_NHAP'), ...(p !== month ? flown(month, p, 'PHI_NHAP') : [])];
      const [lc, rc] = [letterCounts(left), letterCounts(right)];
      if (LETTER_ORDER.some((t) => lc[t] !== rc[t])) continue;
      const leftTerms = sortTerms(left);
      results.push({ monthPalace: month, receiver: r, partner: p, received, emitted, leftTerms, rightTerms: sortTerms(right), text: termsText(leftTerms) });
    }
  }
  return results;
}

// ─── Nhật hạn di khí ─────────────────────────────────────────────────────────────────────────────────
// Giáo trình Đại Hoa: xem lưu nhật thì Lưu niên là thiên, Lưu nguyệt là địa, Lưu nhật là nhân (ứng số) — tr.69–70;
// Tứ Hóa sinh niên là thể, chất bất diệt (tr.58–60); luận vận phải lấy Đại hạn làm trung gian (tr.70). Nên mặc định
// Nhật hạn xét trong Nguyệt hạn, chịu tác động của Sinh niên + Đại vận + Lưu niên + Nguyệt hạn.
// Bước 1 — Nguyệt hạn di khí: cung đang mang Hóa của các lớp trên là thể bị động; can cung đó phi Hóa sang cung nào thì
//   cung ấy nhận di khí (cung bị tác động); ngày ứng là ngày Nhật hạn rơi vào cung đó. Chỉ một bước.
// Bước 2 — Khuyết khí: cung Nhật hạn sau khi nhận còn thiếu chữ nào trong A·B·C·D thì cân bằng bằng
//   (a) nhận khí: cung khác có can phi đúng chữ đó nhập vào (ưu tiên cung đang động trong tháng), hoặc
//   (b) dị khí: can chính cung đó phi chữ thiếu ra ngoài để xem phạm vi (tr.74: đồng cung ABD phi C ra xem phạm vi).
// Cung không có Tứ Hóa sinh niên lẫn Tự Hóa thì không có pháp tượng (tr.75).
// Ví dụ Mai Thị Hương Giang (21/04/1999 giờ Tỵ, nữ), tháng 11/2026: Thiên Di mang Khoa Lưu niên, can Kỷ phi Kỵ Văn Khúc
// nhập Phu Thê → Phu Thê bị tác động, ứng vào các ngày Nhật hạn tại Phu Thê.

export const DAILY_LAYERS: TransformationLayer[] = ['NGUYEN_CUC', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN'];
const ACTIVE_ORIGINS = new Set<HoaOrigin>(['SINH_HOA', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN']);

/** Nguyệt hạn di khí: từ cung đang mang Hóa (theo các lớp đang chọn) phi sang cung nhận. */
export function collectDiKhi(chart: NatalChart, lunarYear: number, lunarMonth: number,
  layers: TransformationLayer[] = DAILY_LAYERS, method: MonthlyLimitMethod = 'tieu_han'): HoaTerm[] {
  const held = new Map<number, string[]>();
  for (const item of collectLayeredTransformations(chart, lunarYear, lunarMonth, method).layers) {
    const origin = LAYER_ORIGIN[item.layer];
    if (!layers.includes(item.layer) || !ACTIVE_ORIGINS.has(origin)) continue;
    held.set(item.palaceIndex, [...(held.get(item.palaceIndex) ?? []), `${HOA_ORIGIN_LABELS[origin]} ${HOA_LETTERS[item.type]} (${item.star})`]);
  }
  const edges = calculateAllFlyingTransformations(chart, 'kham_thien');
  return [...held.entries()].sort((a, b) => a[0] - b[0]).flatMap(([from, causes]) => edges
    .filter((e) => e.sourcePalaceIndex === from && e.mode !== 'ly_tam').map((e) => ({
      letter: HOA_LETTERS[e.type], type: e.type, star: e.star, origin: 'DI_KHI' as const, fromPalaceIndex: from, toPalaceIndex: e.targetPalaceIndex,
      description: `Di khí: ${e.sourcePalaceName} mang ${causes.join(', ')} → can ${e.sourceStem} phi ${e.type} (${e.star}) nhập ${e.targetPalaceName}`,
    })));
}

export interface DailyBalanceDay {
  row: DailyLimitRow;
  balances: TuHoaBalance[]; // quan hệ bình hoành có cung Nhật hạn (đã tính di khí)
  diKhi: HoaTerm[]; // di khí cung Nhật hạn nhận: có thì đây là ngày ứng của cung bị tác động
  khi: HoaTerm[]; // khí của cung Nhật hạn sau khi nhận: Hóa tại cung (Sinh niên + vận) + di khí
  khuyet: KhuyetKhi[]; // chữ còn thiếu trong A·B·C·D và cách cân bằng
  phapTuong: boolean; // có Tứ Hóa sinh niên hoặc Tự Hóa tại cung (tr.75)
  tuong: PhatTuong[]; // tượng phát ra từ khí sau cân bằng (chỉ khi có di khí)
  phiKhi: PhiKhi[]; // khí từ cung Nhật hạn phi đi theo can cung
}

// Nhật hạn phi khí (giáo trình tr.58–60): khí phi đi là dụng (động); cung đích có Hóa làm thể (Sinh niên, hoặc Hóa của
// Đại vận / Lưu niên / Nguyệt hạn tại cung) thì động gặp tĩnh → phát tượng vào ngày đó. Không có thể thì chỉ là khí đi qua.
const ORIGIN_SHORT: Partial<Record<HoaOrigin, string>> = { SINH_HOA: 'SN', DAI_HAN: 'ĐV', LUU_NIEN: 'LN', NGUYET_HAN: 'NH' };
/** Khí tại cung nhận sau khi cung Nhật hạn phi tới: chữ phi tới + các Hóa có sẵn (ghi lớp), ví dụ "A + D(LN)". */
export function phiKhiResult(p: { flight: HoaTerm; the: HoaTerm[] }): string {
  return [p.flight.letter, ...p.the.map((t) => `${t.letter}(${ORIGIN_SHORT[t.origin] ?? t.origin})`)].join(' + ');
}

export interface PhiKhi {
  flight: HoaTerm; // cung Nhật hạn phi đi
  tuHoa: boolean; // sao hóa nằm ngay tại cung Nhật hạn (Tự Hóa ly tâm)
  the: HoaTerm[]; // Hóa làm thể tại cung đích
  level: 'sinh_nien' | 'van' | 'none'; // sinh_nien: có Hóa sinh niên (chất bất diệt); van: chỉ Hóa vận; none: không phát tượng
  tuong: PhatTuong[];
}

export interface KhuyetKhi {
  letter: string; type: TransformationType;
  nhan: (HoaTerm & { active: boolean })[]; // cung khác phi chữ này nhập vào; active = cung đó đang động trong tháng
  diKhi: HoaTerm | null; // can chính cung phi chữ này ra ngoài (xem phạm vi); null nếu là Tự Hóa
  tuHoa: boolean; // can cung tự hóa đúng chữ này
  chosen: HoaTerm | null; // Hóa dùng để cân bằng tượng khí
}

// Tượng phát (tóm lược giáo trình Đại Hoa tr.62–65, 71–72): đơn tượng không thành vật; song tượng trong một cung có tượng riêng.
export interface PhatTuong { kind: 'don' | 'song' | 'nhom'; letters: string; text: string }
const SINGLE_TUONG: Record<string, string> = {
  A: 'Lộc: duyên khởi, việc mới bắt đầu, tiền bạc, cơ hội.',
  B: 'Quyền: duyên biến, thay đổi, tranh giành, chuyên môn và quyền hành.',
  C: 'Khoa: duyên kéo dài, giữ nguyên, danh tiếng, quý nhân, giải ách.',
  D: 'Kỵ: duyên diệt, kết thúc, thu về, nợ và trách nhiệm.',
};
const PAIR_TUONG: Record<string, string> = {
  AB: 'Lộc + Quyền: kinh doanh, lợi lớn hơn danh, tài lực phát đạt.',
  AC: 'Lộc + Khoa: danh lợi song toàn, danh vượt lợi.',
  AD: 'Lộc + Kỵ: hao tài; tình cảm đến nhanh đi nhanh; xung cung đối thì hung.',
  BC: 'Quyền + Khoa: việc kỹ thuật, chuyên môn.',
  BD: 'Quyền + Kỵ: việc đến nhanh, tranh đấu vất vả, thất thường, khó đoán tốt xấu.',
  CD: 'Khoa + Kỵ: sống bằng tay nghề, học thuật; việc chậm, kéo dài, phải rèn giũa.',
};
export function phatTuong(terms: { letter: string }[]): PhatTuong[] {
  const letters = [...new Set(terms.map((t) => t.letter))].sort();
  if (terms.length < 2) return letters.map((l) => ({ kind: 'don' as const, letters: l, text: `Đơn tượng — chưa thành vật. ${SINGLE_TUONG[l]}` }));
  const out: PhatTuong[] = [];
  for (let i = 0; i < letters.length; i++) for (let j = i + 1; j < letters.length; j++) {
    const key = letters[i] + letters[j];
    out.push({ kind: 'song', letters: `${letters[i]} + ${letters[j]}`, text: PAIR_TUONG[key] });
  }
  for (const l of letters) {
    const n = terms.filter((t) => t.letter === l).length;
    if (n > 1) out.push({ kind: 'nhom', letters: Array(n).fill(l).join(' + '), text: `${n} lần ${SINGLE_TUONG[l]} Tượng này được nhấn mạnh.` });
  }
  if (letters.length === 1 && out.length === 0) out.push({ kind: 'don', letters: letters[0], text: SINGLE_TUONG[letters[0]] });
  return out;
}

export function dailyBalanceFlow(
  chart: NatalChart, lunarYear: number, lunarMonth: number, method: MonthlyLimitMethod = 'tieu_han',
  layers: TransformationLayer[] = DAILY_LAYERS,
): { all: TuHoaBalance[]; diKhi: HoaTerm[]; days: DailyBalanceDay[] } {
  const diKhi = collectDiKhi(chart, lunarYear, lunarMonth, layers, method);
  const edges = calculateAllFlyingTransformations(chart, 'kham_thien');
  const name = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? String(index);
  const held = (palace: number): HoaTerm[] => collectLayeredTransformations(chart, lunarYear, lunarMonth, method).layers
    .filter((item) => layers.includes(item.layer) && item.palaceIndex === palace).map((item) => ({
      letter: HOA_LETTERS[item.type], type: item.type, star: item.star, origin: LAYER_ORIGIN[item.layer], fromPalaceIndex: null, toPalaceIndex: palace,
      description: `${HOA_ORIGIN_LABELS[LAYER_ORIGIN[item.layer]]} ${item.type} (${item.star}) tại ${name(palace)}` }));
  const all = findTuHoaBalances(chart, lunarYear, lunarMonth, { layers, includeMonth: true, diKhi, monthlyMethod: method });
  const { rows } = calculateDailyLimits(chart, lunarYear, lunarMonth, method);
  return { all, diKhi, days: rows.map((row) => ({
    row,
    balances: all.filter((b) => b.left === row.branchIndex || b.right === row.branchIndex),
    ...(() => {
      const received = diKhi.filter((t) => t.toPalaceIndex === row.branchIndex);
      const palace = row.branchIndex;
      const khi = sortTerms([...held(palace), ...received]);
      const own = edges.filter((e) => e.sourcePalaceIndex === palace);
      const activeFrom = new Set(diKhi.map((t) => t.fromPalaceIndex));
      const khuyet: KhuyetKhi[] = (['Lộc', 'Quyền', 'Khoa', 'Kỵ'] as TransformationType[])
        .filter((type) => !khi.some((t) => t.type === type)).map((type) => {
          const nhan = edges.filter((e) => e.type === type && e.targetPalaceIndex === palace && e.sourcePalaceIndex !== palace).map((e) => ({
            letter: HOA_LETTERS[type], type, star: e.star, origin: 'PHI_NHAP' as const, fromPalaceIndex: e.sourcePalaceIndex, toPalaceIndex: palace,
            active: activeFrom.has(e.sourcePalaceIndex),
            description: `Nhận khí: can ${e.sourceStem} cung ${e.sourcePalaceName} phi ${type} (${e.star}) nhập ${name(palace)}` }))
            .sort((x, y) => Number(y.active) - Number(x.active));
          const out = own.find((e) => e.type === type)!;
          const tuHoa = out.mode === 'ly_tam';
          const xuat: HoaTerm | null = tuHoa ? null : { letter: HOA_LETTERS[type], type, star: out.star, origin: 'PHI_XUAT', fromPalaceIndex: palace,
            toPalaceIndex: out.targetPalaceIndex, description: `Dị khí: can ${out.sourceStem} cung ${name(palace)} phi ${type} (${out.star}) ra ${out.targetPalaceName} — xem phạm vi` };
          const chosen = nhan.find((n) => n.active) ?? xuat ?? nhan[0] ?? null;
          return { letter: HOA_LETTERS[type], type, nhan, diKhi: xuat, tuHoa, chosen };
        });
      const phapTuong = khi.some((t) => t.origin === 'SINH_HOA') || own.some((e) => e.mode === 'ly_tam');
      const balanced = sortTerms([...khi, ...khuyet.flatMap((k) => (k.chosen ? [k.chosen] : []))]);
      const phiKhi: PhiKhi[] = own.map((e) => {
        const tuHoa = e.mode === 'ly_tam';
        const flight: HoaTerm = { letter: HOA_LETTERS[e.type], type: e.type, star: e.star, origin: 'PHI_XUAT', fromPalaceIndex: palace,
          toPalaceIndex: e.targetPalaceIndex, description: tuHoa
            ? `Can ${e.sourceStem} cung ${name(palace)} tự hóa ${e.type} (${e.star}) — ly tâm, khí xuất ra ngoài`
            : `Can ${e.sourceStem} cung ${name(palace)} phi ${e.type} (${e.star}) nhập ${e.targetPalaceName}` };
        const the = tuHoa ? [] : held(e.targetPalaceIndex);
        const level = the.some((t) => t.origin === 'SINH_HOA') ? 'sinh_nien' as const : the.length ? 'van' as const : 'none' as const;
        return { flight, tuHoa, the, level, tuong: level === 'none' ? [] : phatTuong([flight, ...the]) };
      }).sort((a, b) => 'ABCD'.indexOf(a.flight.letter) - 'ABCD'.indexOf(b.flight.letter));
      return { diKhi: received, khi, khuyet, phapTuong, tuong: received.length ? phatTuong(balanced) : [], phiKhi };
    })(),
  })) };
}
