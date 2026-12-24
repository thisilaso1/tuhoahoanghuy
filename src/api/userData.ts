// Saved charts and limit days (ngày ứng hạn) stored on the server per account.
import { getOpenedSavedChart } from '../state/openedSavedChart';
import type { BirthInput, NatalChart, TransformationType } from '../domain/types';
import type { DailyLimitRow, TransformationCounts } from '../domain/dailyLimits';
import { DAILY_LIMIT_PROFILE_ID } from '../domain/dailyLimits';
import type { ScoreComponent } from '../domain/palaceScore';

export type ChartSchool = 'kham_thien' | 'nam_phai';

export interface SavedChart {
  id: string;
  name: string;
  school: ChartSchool;
  birthInput: BirthInput;
  createdAt: string;
  updatedAt: string;
  /** Only in admin views. */
  owner?: { id: string; name: string; email: string };
}

export type MatchStatus = 'pending' | 'matched' | 'partial' | 'missed';
export const MATCH_LABELS: Record<MatchStatus, string> = {
  pending: 'Chưa đối chiếu', matched: 'Đúng', partial: 'Đúng một phần', missed: 'Không đúng',
};

export interface LimitSnapshot {
  counts: TransformationCounts;
  combinations: string[];
  transformations: { layer: string; type: TransformationType; star: string; palaceIndex: number }[];
  profileId: string | null;
}

export interface LimitEvent {
  id: string;
  chartId: string;
  chartName: string;
  lunarDate: { day: number; month: number; year: number; isLeap: boolean };
  solarDate: string;
  branchIndex: number;
  palaceName: string;
  snapshot: LimitSnapshot;
  prediction: string;
  note: string;
  actualEvent: string;
  match: MatchStatus;
  createdAt: string;
  updatedAt: string;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init.body ? { 'Content-Type': 'application/json', ...(init.headers ?? {}) } : init.headers,
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(response.status === 401 ? 'Vui lòng đăng nhập.' : data?.message ?? 'Không lưu được dữ liệu. Vui lòng thử lại.');
  }
  return data as T;
}

export const listCharts = (q = '') =>
  call<{ items: SavedChart[] }>('/api/auth/charts' + (q ? '?q=' + encodeURIComponent(q) : '')).then((r) => r.items);
/** Admin: every account's charts with their owner; q matches the chart name or the owner's name / email. */
export const listAllCharts = (q = '') =>
  call<{ items: SavedChart[] }>('/api/auth/charts?all=1' + (q ? '&q=' + encodeURIComponent(q) : '')).then((r) => r.items);
export const getSavedChart = (id: string) => call<SavedChart>('/api/auth/charts/' + id);
export const createSavedChart = (name: string, birthInput: BirthInput, school: ChartSchool) =>
  call<SavedChart>('/api/auth/charts', { method: 'POST', body: JSON.stringify({ name, birthInput, school }) });
export const updateSavedChart = (id: string, change: { name?: string; school?: ChartSchool; birthInput?: Partial<BirthInput> }) =>
  call<SavedChart>('/api/auth/charts/' + id, { method: 'PATCH', body: JSON.stringify(change) });
export const deleteSavedChart = (id: string) =>
  call<{ deleted: string; events: number }>('/api/auth/charts/' + id, { method: 'DELETE' });

/** Birth inputs of a chart on screen, as stored for a saved chart. */
export function chartBirthInput(chart: NatalChart): BirthInput {
  return { name: chart.name, date: chart.solarDate, time: chart.time, gender: chart.gender, calendar: 'solar',
    isLeapMonth: false, forecastYear: chart.forecastYear };
}

const sameNatal = (a: BirthInput, b: BirthInput) => a.date === b.date && a.time === b.time && a.gender === b.gender
  && (a.calendar ?? 'solar') === (b.calendar ?? 'solar') && Boolean(a.isLeapMonth) === Boolean(b.isLeapMonth);

/** Saves a chart from its birth inputs (any person, solar or lunar), reusing an identical saved one. */
export async function saveBirthInput(name: string, input: BirthInput, school: ChartSchool): Promise<SavedChart> {
  const existing = (await listCharts(name)).find((item) => item.name === name && sameNatal(item.birthInput, input));
  return existing ?? createSavedChart(name, { ...input, name }, school);
}

/** The saved chart for the chart on screen if the account already has it (does not create one). */
export async function findSavedChart(chart: NatalChart): Promise<SavedChart | undefined> {
  // Opened from a saved list (for an admin possibly another account's chart): use that saved chart.
  const opened = getOpenedSavedChart();
  if (opened && opened.natalId === chart.id) return getSavedChart(opened.savedId);
  const input = chartBirthInput(chart);
  return (await listCharts(chart.name)).find((item) => item.name === chart.name && sameNatal(item.birthInput, input));
}

/** The saved chart for the chart on screen, saving it first when the account does not have it yet. */
export function ensureSavedChart(chart: NatalChart, school: ChartSchool): Promise<SavedChart> {
  // Never copy an opened chart (e.g. a user's chart the admin is reading) into the current account.
  const opened = getOpenedSavedChart();
  if (opened && opened.natalId === chart.id) return getSavedChart(opened.savedId);
  return saveBirthInput(chart.name, chartBirthInput(chart), school);
}

export function listLimitEvents(filter: { chartId?: string; palace?: string; month?: string; from?: string; to?: string; all?: boolean } = {}) {
  const query = new URLSearchParams(Object.entries({ ...filter, all: filter.all ? '1' : '' }).filter(([, value]) => value) as [string, string][]);
  const text = query.toString();
  return call<{ items: LimitEvent[] }>('/api/auth/limit-events' + (text ? '?' + text : '')).then((r) => r.items);
}

/** Saves several limit days at once, each with the Tứ Hóa snapshot computed now. */
export function saveLimitDays(chartId: string, rows: DailyLimitRow[], prediction: (row: DailyLimitRow) => string, note = '') {
  const events = rows.map((row) => ({
    lunarDate: { day: row.lunarDay, month: row.lunarMonth, year: row.lunarYear, isLeap: false },
    solarDate: row.solarDate,
    branchIndex: row.branchIndex,
    palaceName: row.palaceName,
    snapshot: { counts: row.counts, combinations: row.combinations, profileId: DAILY_LIMIT_PROFILE_ID,
      transformations: row.transformations.map(({ layer, type, star, palaceIndex }) => ({ layer, type, star, palaceIndex })) },
    prediction: prediction(row),
    note,
  }));
  return call<{ items: LimitEvent[] }>('/api/auth/limit-events', { method: 'POST', body: JSON.stringify({ chartId, events }) })
    .then((r) => r.items);
}

export const updateLimitEvent = (id: string, change: Partial<Pick<LimitEvent, 'prediction' | 'note' | 'actualEvent' | 'match'>>) =>
  call<LimitEvent>('/api/auth/limit-events/' + id, { method: 'PATCH', body: JSON.stringify(change) });
export const deleteLimitEvent = (id: string) => call<{ deleted: string }>('/api/auth/limit-events/' + id, { method: 'DELETE' });

/** Default prediction text from the Tứ Hóa counts; the user edits it before or after saving. */
export function defaultPrediction(row: DailyLimitRow): string {
  const counts = (['Lộc', 'Quyền', 'Khoa', 'Kỵ'] as TransformationType[])
    .filter((type) => row.counts[type]).map((type) => `${row.counts[type]} ${type}`).join(', ');
  return `Nhật hạn tại ${row.palaceName}` + (counts ? `: ${counts}` : ': không có hóa tượng')
    + (row.combinations.length ? ` (${row.combinations.join(', ')})` : '') + '.';
}

export interface PalaceScore {
  id: string;
  chartId: string;
  chartName: string;
  palaceIndex: number;
  palaceName: string;
  solarDate: string;
  lunarDate: { day: number; month: number; year: number; isLeap: boolean };
  components: ScoreComponent[];
  formula: string;
  numeric: string;
  total: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface PalaceScoreInput {
  palaceIndex: number;
  palaceName: string;
  solarDate: string;
  lunarDate: { day: number; month: number; year: number; isLeap: boolean };
  components: ScoreComponent[];
  note: string;
}

export function listPalaceScores(filter: { chartId?: string; palaceIndex?: number; month?: string; all?: boolean } = {}) {
  const query = new URLSearchParams();
  if (filter.all) query.set('all', '1');
  if (filter.chartId) query.set('chartId', filter.chartId);
  if (filter.palaceIndex !== undefined) query.set('palaceIndex', String(filter.palaceIndex));
  if (filter.month) query.set('month', filter.month);
  const text = query.toString();
  return call<{ items: PalaceScore[] }>('/api/auth/palace-scores' + (text ? '?' + text : '')).then((r) => r.items);
}
export const createPalaceScore = (chartId: string, input: PalaceScoreInput) =>
  call<PalaceScore>('/api/auth/palace-scores', { method: 'POST', body: JSON.stringify({ chartId, ...input }) });
export const updatePalaceScore = (id: string, input: Partial<PalaceScoreInput>) =>
  call<PalaceScore>('/api/auth/palace-scores/' + id, { method: 'PATCH', body: JSON.stringify(input) });
export const deletePalaceScore = (id: string) => call<{ deleted: string }>('/api/auth/palace-scores/' + id, { method: 'DELETE' });


// ─── Bình hoành nhân tạo: saved Phi Hóa traces ───
export interface BalanceTraceStep { from: number; to: number; type: TransformationType; star: string; stem: string; mode: 'flying' | 'ly_tam' | 'huong_tam'; description: string }
export interface BalanceTraceInput {
  palaceIndex: number;
  palaceName: string;
  state: 'balanced' | 'unbalanced';
  hoaType: TransformationType;
  steps: BalanceTraceStep[];
  end: 'tu_hoa' | 'loop' | 'max_steps' | null;
  monthPalaceIndex?: number;
  equation?: string;
  solarDate: string;
  lunarDate: { day: number; month: number; year: number; isLeap: boolean };
  eventImage: string;
  note: string;
}
export interface BalanceTrace extends BalanceTraceInput {
  id: string; chartId: string; chartName: string; actualEvent: string; match: MatchStatus; createdAt: string; updatedAt: string;
}
export function listBalanceTraces(filter: { chartId?: string; month?: string; all?: boolean } = {}) {
  const query = new URLSearchParams();
  if (filter.all) query.set('all', '1');
  if (filter.chartId) query.set('chartId', filter.chartId);
  if (filter.month) query.set('month', filter.month);
  const text = query.toString();
  return call<{ items: BalanceTrace[] }>('/api/auth/balance-traces' + (text ? '?' + text : '')).then((r) => r.items);
}
export const createBalanceTrace = (chartId: string, input: BalanceTraceInput) =>
  call<BalanceTrace>('/api/auth/balance-traces', { method: 'POST', body: JSON.stringify({ chartId, ...input }) });
export const updateBalanceTrace = (id: string, input: Partial<Pick<BalanceTrace, 'eventImage' | 'actualEvent' | 'note' | 'match'>>) =>
  call<BalanceTrace>('/api/auth/balance-traces/' + id, { method: 'PATCH', body: JSON.stringify(input) });
export const deleteBalanceTrace = (id: string) => call<{ deleted: string }>('/api/auth/balance-traces/' + id, { method: 'DELETE' });

// Luận đoán của lá số: the user's own written predictions, compared later with the actual event.
export type PredictionScope = 'tong_quat' | 'dai_han' | 'luu_nien' | 'nguyet_han' | 'nhat_han';
export const PREDICTION_SCOPE_LABELS: Record<PredictionScope, string> = {
  tong_quat: 'Tổng quát', dai_han: 'Đại hạn', luu_nien: 'Lưu niên', nguyet_han: 'Nguyệt hạn', nhat_han: 'Nhật hạn',
};
export interface ChartPredictionInput {
  title: string;
  topic: string;
  scope: PredictionScope;
  palaceIndex: number | null;
  palaceName: string;
  targetYear: number | null;
  targetMonth: number | null;
  targetDate: string | null;
  content: string;
  /** Formatted content from the editor (sanitized by the server); empty for plain-text luận đoán. */
  contentHtml: string;
  note: string;
}
export interface ChartPrediction extends ChartPredictionInput {
  id: string; chartId: string; chartName: string; actualEvent: string; match: MatchStatus; createdAt: string; updatedAt: string;
  questionId: string | null; authorName: string; authorRole: 'admin' | 'user'; canEdit: boolean;
}
export const listChartPredictions = (chartId?: string) =>
  call<{ items: ChartPrediction[] }>('/api/auth/chart-predictions' + (chartId ? '?chartId=' + encodeURIComponent(chartId) : '')).then((r) => r.items);
export const createChartPrediction = (chartId: string, input: ChartPredictionInput & { questionId?: string }) =>
  call<ChartPrediction>('/api/auth/chart-predictions', { method: 'POST', body: JSON.stringify({ chartId, ...input }) });
export const updateChartPrediction = (id: string, input: Partial<ChartPredictionInput & Pick<ChartPrediction, 'actualEvent' | 'match'>>) =>
  call<ChartPrediction>('/api/auth/chart-predictions/' + id, { method: 'PATCH', body: JSON.stringify(input) });
export const deleteChartPrediction = (id: string) => call<{ deleted: string }>('/api/auth/chart-predictions/' + id, { method: 'DELETE' });

// Câu hỏi cần luận: users ask about their charts; the admin orders the queue, searches it and answers with a luận đoán.
export type QuestionStatus = 'open' | 'answered' | 'closed';
export const QUESTION_STATUS_LABELS: Record<QuestionStatus, string> = { open: 'Đang chờ luận', answered: 'Đã luận', closed: 'Đã đóng' };
export interface ChartQuestion {
  id: string; chartId: string; chartName: string; question: string; status: QuestionStatus; rank: number;
  predictionId: string | null; createdAt: string; updatedAt: string; answeredAt: string | null;
  owner?: { id: string; name: string; email: string };
}
export function listQuestions(filter: { chartId?: string; status?: QuestionStatus; q?: string } = {}) {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value) as [string, string][]).toString();
  return call<{ items: ChartQuestion[] }>('/api/auth/questions' + (query ? '?' + query : '')).then((r) => r.items);
}
export const askQuestion = (chartId: string, question: string) =>
  call<ChartQuestion>('/api/auth/questions', { method: 'POST', body: JSON.stringify({ chartId, question }) });
export const updateQuestion = (id: string, change: Partial<Pick<ChartQuestion, 'question' | 'status' | 'rank'>>) =>
  call<ChartQuestion>('/api/auth/questions/' + id, { method: 'PATCH', body: JSON.stringify(change) });
export const deleteQuestion = (id: string) => call<{ deleted: string }>('/api/auth/questions/' + id, { method: 'DELETE' });
export const reorderQuestions = (ids: string[]) =>
  call<{ ordered: number }>('/api/auth/questions/reorder', { method: 'POST', body: JSON.stringify({ ids }) });
