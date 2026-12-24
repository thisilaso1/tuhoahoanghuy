import { collectLayeredTransformations, type TransformationLayer } from './dailyLimits';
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
    layers: chosenLayers = ['NGUYEN_CUC', 'DAI_HAN', 'LUU_NIEN', 'NGUYET_HAN'] } = options;
  const natureOf = (type: TransformationType, star: string) => (natureLevel === 'type' ? type : `${type}:${star}`);
  const palaceName = (index: number) => chart.palaces.find((p) => p.index === index)?.name ?? String(index);
  const byId = new Map<string, Omit<BinhHoanhVariable, 'name'>>();
  const occurrences: Array<{ palace: number; id: string; sign: 1 | -1 }> = [];
  const add = (variable: Omit<BinhHoanhVariable, 'name'>, palace: number, sign: 1 | -1) => {
    if (!byId.has(variable.id)) byId.set(variable.id, variable);
    occurrences.push({ palace, id: variable.id, sign });
  };

  const { layers, decadePalaceIndex } = collectLayeredTransformations(chart, lunarYear, lunarMonth);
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
