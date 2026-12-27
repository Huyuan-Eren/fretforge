import type { StringIndex } from '../music/types';
import type { MemoryItemStats } from './types';

export function cellKey(stringIndex: StringIndex, fret: number): string {
  return `cell:s${stringIndex}:f${fret}`;
}

export function intervalKey(semitones: number, crossesBString: boolean): string {
  const s = ((semitones % 12) + 12) % 12;
  return `interval:${s}:${crossesBString ? 'bshift' : 'std'}`;
}

export function chordKey(chordId: string, inversion: number): string {
  return `chord:${chordId}:inv${inversion}`;
}

export function scaleCharKey(scaleId: string): string {
  return `scale:${scaleId}`;
}

export function parseCellKey(key: string): { stringIndex: StringIndex; fret: number } | null {
  const m = /^cell:s([0-5]):f(\d{1,2})$/.exec(key);
  if (!m) return null;
  const s = Number(m[1]) as StringIndex;
  const f = Number(m[2]);
  if (f < 0 || f > 24) return null;
  return { stringIndex: s, fret: f };
}

export function createEmptyStats(key: string, now = Date.now()): MemoryItemStats {
  return {
    key,
    attempts: 0,
    correct: 0,
    streak: 0,
    totalResponseMs: 0,
    lastResponseMs: 0,
    easeFactor: 2.5,
    intervalDays: 0,
    dueAt: now,
    lastPracticedAt: 0,
  };
}

/**
 * 轻量 SM-2 变体更新逻辑：结合正误与反应速度（ms）更新复习间隔与熟练度因子。
 */
export function updateMemoryStats(
  prev: MemoryItemStats | undefined,
  key: string,
  isCorrect: boolean,
  responseMs: number,
  now = Date.now(),
): MemoryItemStats {
  const base = prev ?? createEmptyStats(key, now);
  const clampedMs = Math.max(50, Math.min(60000, Math.round(responseMs)));
  const attempts = base.attempts + 1;
  const correct = base.correct + (isCorrect ? 1 : 0);
  const totalResponseMs = base.totalResponseMs + clampedMs;

  if (!isCorrect) {
    return {
      key,
      attempts,
      correct,
      streak: 0,
      totalResponseMs,
      lastResponseMs: clampedMs,
      easeFactor: Math.max(1.3, Number((base.easeFactor - 0.2).toFixed(2))),
      intervalDays: 0.05,
      dueAt: now + 60 * 1000, // 答错 1 分钟后即可优先回炉
      lastPracticedAt: now,
    };
  }

  // 答对但反应偏慢时，质量分降低以限制间隔膨胀
  const quality = clampedMs <= 1600 ? 5 : clampedMs <= 2800 ? 4 : 3;
  const nextStreak = base.streak + 1;
  let nextIntervalDays = 1;
  if (nextStreak === 1) nextIntervalDays = quality >= 4 ? 0.5 : 0.2;
  else if (nextStreak === 2) nextIntervalDays = quality >= 4 ? 2 : 1;
  else nextIntervalDays = Math.min(60, Math.max(1, base.intervalDays * base.easeFactor));

  const easeDelta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  const nextEase = Math.max(1.3, Math.min(3.0, Number((base.easeFactor + easeDelta).toFixed(2))));

  return {
    key,
    attempts,
    correct,
    streak: nextStreak,
    totalResponseMs,
    lastResponseMs: clampedMs,
    easeFactor: nextEase,
    intervalDays: Number(nextIntervalDays.toFixed(2)),
    dueAt: now + nextIntervalDays * 24 * 60 * 60 * 1000,
    lastPracticedAt: now,
  };
}

/**
 * 计算抽取优先级权重：
 * - 未练项给探索基准分 1.8
 * - 错误率越高、平均耗时 > 2500ms 越久、到期时间越久，权重越高
 */
export function computePriorityWeight(stats: MemoryItemStats | undefined, now = Date.now()): number {
  if (!stats || stats.attempts === 0) return 1.8;

  const accuracy = stats.correct / stats.attempts;
  const errorRate = 1 - accuracy;
  const avgMs = stats.totalResponseMs / stats.attempts;

  const errorBoost = errorRate * 5.0;
  const speedPenalty = avgMs > 2500 ? Math.min(2.5, (avgMs - 2500) / 1500) : 0;
  const overdueHours = Math.max(0, (now - stats.dueAt) / (60 * 60 * 1000));
  const overdueBoost = overdueHours > 0 ? Math.min(2.5, 0.6 + overdueHours / 24) : 0;
  const masteredFloor = accuracy >= 0.9 && avgMs <= 1800 && stats.streak >= 3 ? 0.35 : 1.0;

  return Math.max(0.25, masteredFloor + errorBoost + speedPenalty + overdueBoost);
}

export function pickWeighted<T>(
  items: readonly T[],
  weightFn: (item: T) => number,
  rng: () => number = Math.random,
): T {
  if (items.length === 0) {
    throw new Error('pickWeighted received empty array');
  }
  if (items.length === 1) return items[0];

  const weights = items.map((item) => Math.max(0.01, weightFn(item)));
  const total = weights.reduce((acc, w) => acc + w, 0);
  let target = rng() * total;
  for (let i = 0; i < items.length; i++) {
    target -= weights[i];
    if (target <= 0) return items[i];
  }
  return items[items.length - 1];
}
