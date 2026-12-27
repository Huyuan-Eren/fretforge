import { INTERVAL_INFO } from '../music/intervals';
import type { StringIndex } from '../music/types';
import { cellKey, intervalKey } from './srs';
import type { MemoryItemStats } from './types';

export type MasteryLevel = 'untested' | 'weak' | 'learning' | 'mastered';

export interface CellHeatmapDatum {
  stringIndex: StringIndex;
  fret: number;
  attempts: number;
  correct: number;
  accuracy: number;
  avgResponseMs: number;
  score: number;
  level: MasteryLevel;
}

export interface IntervalHeatmapDatum {
  semitones: number;
  short: string;
  chineseName: string;
  attempts: number;
  accuracy: number;
  avgResponseMs: number;
  level: MasteryLevel;
}

function classifyMastery(attempts: number, accuracy: number, avgResponseMs: number): MasteryLevel {
  if (attempts === 0) return 'untested';
  if (accuracy < 0.65 || avgResponseMs > 3800) return 'weak';
  if (accuracy >= 0.85 && avgResponseMs <= 2200 && attempts >= 2) return 'mastered';
  return 'learning';
}

export function buildFretboardHeatmap(
  statsMap: Record<string, MemoryItemStats>,
  maxFret = 24,
): CellHeatmapDatum[][] {
  const rows: CellHeatmapDatum[][] = [];
  for (let s = 0; s < 6; s++) {
    const stringIndex = s as StringIndex;
    const row: CellHeatmapDatum[] = [];
    for (let fret = 0; fret <= maxFret; fret++) {
      const stats = statsMap[cellKey(stringIndex, fret)];
      const attempts = stats?.attempts ?? 0;
      const correct = stats?.correct ?? 0;
      const accuracy = attempts > 0 ? correct / attempts : 0;
      const avgResponseMs = attempts > 0 ? (stats?.totalResponseMs ?? 0) / attempts : 0;
      const speedFactor = attempts > 0 ? Math.max(0.2, Math.min(1, 2200 / Math.max(800, avgResponseMs))) : 0;
      const score = attempts > 0 ? Number((accuracy * 0.75 + speedFactor * 0.25).toFixed(3)) : 0;
      row.push({
        stringIndex,
        fret,
        attempts,
        correct,
        accuracy,
        avgResponseMs: Math.round(avgResponseMs),
        score,
        level: classifyMastery(attempts, accuracy, avgResponseMs),
      });
    }
    rows.push(row);
  }
  return rows;
}

export function buildIntervalHeatmap(
  statsMap: Record<string, MemoryItemStats>,
): IntervalHeatmapDatum[] {
  return INTERVAL_INFO.map((info) => {
    const std = statsMap[intervalKey(info.semitones, false)];
    const bs = statsMap[intervalKey(info.semitones, true)];
    const attempts = (std?.attempts ?? 0) + (bs?.attempts ?? 0);
    const correct = (std?.correct ?? 0) + (bs?.correct ?? 0);
    const totalMs = (std?.totalResponseMs ?? 0) + (bs?.totalResponseMs ?? 0);
    const accuracy = attempts > 0 ? correct / attempts : 0;
    const avgResponseMs = attempts > 0 ? Math.round(totalMs / attempts) : 0;
    return {
      semitones: info.semitones,
      short: info.short,
      chineseName: info.chineseName,
      attempts,
      accuracy,
      avgResponseMs,
      level: classifyMastery(attempts, accuracy, avgResponseMs),
    };
  });
}

export function summarizeWeakCells(heatmap: CellHeatmapDatum[][], limit = 6): CellHeatmapDatum[] {
  return heatmap
    .flat()
    .filter((c) => c.level === 'weak')
    .sort((a, b) => a.score - b.score || b.attempts - a.attempts)
    .slice(0, limit);
}
