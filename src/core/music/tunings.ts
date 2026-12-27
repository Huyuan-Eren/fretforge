import type { TuningPreset } from './types';
import { formatMidiNoteName } from './notes';

export const PRESET_TUNINGS: TuningPreset[] = [
  {
    id: 'standard',
    name: '标准调弦 (EADGBE)',
    stringsMidi: [64, 59, 55, 50, 45, 40],
  },
  {
    id: 'drop-d',
    name: 'Drop D (DADGBE)',
    stringsMidi: [64, 59, 55, 50, 45, 38],
  },
  {
    id: 'eb-standard',
    name: '降半音 (Eb Standard)',
    stringsMidi: [63, 58, 54, 49, 44, 39],
  },
  {
    id: 'd-standard',
    name: '降全音 (D Standard)',
    stringsMidi: [62, 57, 53, 48, 43, 38],
  },
  {
    id: 'dadgad',
    name: 'DADGAD',
    stringsMidi: [62, 57, 55, 50, 45, 38],
  },
];

export const DEFAULT_TUNING = PRESET_TUNINGS[0];

export function createCustomTuning(
  name: string,
  stringsMidi: [number, number, number, number, number, number],
  id?: string,
): TuningPreset {
  const safeName = name.trim() || '自定义调弦';
  const clamped = stringsMidi.map((m) => Math.max(28, Math.min(76, Math.round(m)))) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return {
    id: id ?? `custom-${Date.now()}`,
    name: safeName,
    stringsMidi: clamped,
    isCustom: true,
  };
}

/** 按 6 弦（低音）到 1 弦（高音）输出调弦摘要字符串 */
export function getTuningSummary(tuning: TuningPreset, preferFlat = false): string {
  return [...tuning.stringsMidi]
    .reverse()
    .map((midi) => formatMidiNoteName(midi, preferFlat).replace(/\d+$/, ''))
    .join(' ');
}
