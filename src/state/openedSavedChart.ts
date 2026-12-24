import { useSyncExternalStore } from 'react';

/** The saved chart (account copy) behind the chart on screen, when it was opened from a saved list or the admin queue.
 *  Lets an admin write luận đoán on another account's chart, which their own chart list does not contain. */
export interface OpenedSavedChart {
  savedId: string;
  natalId: string;
  ownerName?: string;
  ownerEmail?: string;
  questionId?: string;
  question?: string;
}

let current: OpenedSavedChart | null = null;
const listeners = new Set<() => void>();
export function setOpenedSavedChart(value: OpenedSavedChart | null) {
  current = value;
  listeners.forEach((listener) => listener());
}
export const getOpenedSavedChart = () => current;
export function useOpenedSavedChart(): OpenedSavedChart | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => current);
}
