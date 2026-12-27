import type { IntervalInfo, StringIndex, TuningPreset } from './types';

export const INTERVAL_INFO: readonly IntervalInfo[] = [
  { semitones: 0, short: 'R', chineseName: '根音', role: 'root', colorVar: 'var(--note-root)' },
  { semitones: 1, short: 'b2', chineseName: '小二度', role: 'extension', colorVar: 'var(--note-extension)' },
  { semitones: 2, short: '2', chineseName: '大二度', role: 'extension', colorVar: 'var(--note-extension)' },
  { semitones: 3, short: 'b3', chineseName: '小三度', role: 'third', colorVar: 'var(--note-third)' },
  { semitones: 4, short: '3', chineseName: '大三度', role: 'third', colorVar: 'var(--note-third)' },
  { semitones: 5, short: '4', chineseName: '纯四度', role: 'extension', colorVar: 'var(--note-extension)' },
  { semitones: 6, short: 'b5', chineseName: '减五/增四', role: 'fifth', colorVar: 'var(--note-fifth)' },
  { semitones: 7, short: '5', chineseName: '纯五度', role: 'fifth', colorVar: 'var(--note-fifth)' },
  { semitones: 8, short: 'b6', chineseName: '小六度', role: 'extension', colorVar: 'var(--note-extension)' },
  { semitones: 9, short: '6', chineseName: '大六度', role: 'extension', colorVar: 'var(--note-extension)' },
  { semitones: 10, short: 'b7', chineseName: '小七度', role: 'seventh', colorVar: 'var(--note-seventh)' },
  { semitones: 11, short: '7', chineseName: '大七度', role: 'seventh', colorVar: 'var(--note-seventh)' },
];

export function getIntervalInfo(semitones: number): IntervalInfo {
  const idx = ((semitones % 12) + 12) % 12;
  return INTERVAL_INFO[idx];
}

/**
 * 判断两根弦之间是否跨越 3 弦（index=2）与 2 弦（index=1）边界。
 * 标准调弦下此处弦距为大三度（4 半音），而非其余相邻弦的纯四度（5 半音）。
 */
export function crossesBStringBoundary(s1: StringIndex, s2: StringIndex): boolean {
  const low = Math.max(s1, s2);
  const high = Math.min(s1, s2);
  return high <= 1 && low >= 2;
}

/**
 * 动态判断当前调弦下，两弦之间是否包含非纯四度（≠5 半音）的相邻弦间距。
 */
export function hasIrregularStringInterval(
  tuning: TuningPreset,
  s1: StringIndex,
  s2: StringIndex,
): boolean {
  const low = Math.max(s1, s2);
  const high = Math.min(s1, s2);
  for (let s = low; s > high; s--) {
    const diff = tuning.stringsMidi[s - 1] - tuning.stringsMidi[s];
    if (diff !== 5) return true;
  }
  return false;
}
