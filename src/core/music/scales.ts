import type { FretPosition, PitchClass, ScaleDefinition, ScaleId, StringIndex, TuningPreset } from './types';
import { getFretMidi, mod12 } from './notes';

export const SCALES: readonly ScaleDefinition[] = [
  {
    id: 'major',
    name: '自然大调 (Ionian)',
    englishName: 'Major / Ionian',
    quality: 'major',
    tier: 'beginner',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', '2', '3', '4', '5', '6', '7'],
    characteristicIntervals: [4, 11],
  },
  {
    id: 'minor',
    name: '自然小调 (Aeolian)',
    englishName: 'Natural Minor / Aeolian',
    quality: 'minor',
    tier: 'beginner',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', '2', 'b3', '4', '5', 'b6', 'b7'],
    characteristicIntervals: [8],
  },
  {
    id: 'major-pentatonic',
    name: '大调五声音阶',
    englishName: 'Major Pentatonic',
    quality: 'major',
    tier: 'beginner',
    intervals: [0, 2, 4, 7, 9],
    letterSteps: [0, 1, 2, 4, 5],
    degreeLabels: ['R', '2', '3', '5', '6'],
    characteristicIntervals: [4, 9],
  },
  {
    id: 'minor-pentatonic',
    name: '小调五声音阶',
    englishName: 'Minor Pentatonic',
    quality: 'minor',
    tier: 'beginner',
    intervals: [0, 3, 5, 7, 10],
    letterSteps: [0, 2, 3, 4, 6],
    degreeLabels: ['R', 'b3', '4', '5', 'b7'],
    characteristicIntervals: [3, 10],
  },
  {
    id: 'minor-blues',
    name: '小调布鲁斯音阶',
    englishName: 'Minor Blues',
    quality: 'minor',
    tier: 'intermediate',
    intervals: [0, 3, 5, 6, 7, 10],
    letterSteps: [0, 2, 3, 4, 4, 6],
    degreeLabels: ['R', 'b3', '4', 'b5', '5', 'b7'],
    characteristicIntervals: [6],
  },
  {
    id: 'dorian',
    name: 'Dorian 调式',
    englishName: 'Dorian',
    quality: 'minor',
    tier: 'advanced',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', '2', 'b3', '4', '5', '6', 'b7'],
    characteristicIntervals: [9],
  },
  {
    id: 'phrygian',
    name: 'Phrygian 调式',
    englishName: 'Phrygian',
    quality: 'minor',
    tier: 'advanced',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', 'b2', 'b3', '4', '5', 'b6', 'b7'],
    characteristicIntervals: [1],
  },
  {
    id: 'lydian',
    name: 'Lydian 调式',
    englishName: 'Lydian',
    quality: 'major',
    tier: 'advanced',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', '2', '3', '#4', '5', '6', '7'],
    characteristicIntervals: [6],
  },
  {
    id: 'mixolydian',
    name: 'Mixolydian 调式',
    englishName: 'Mixolydian',
    quality: 'major',
    tier: 'advanced',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', '2', '3', '4', '5', '6', 'b7'],
    characteristicIntervals: [10],
  },
  {
    id: 'locrian',
    name: 'Locrian 调式',
    englishName: 'Locrian',
    quality: 'diminished',
    tier: 'advanced',
    intervals: [0, 1, 3, 5, 6, 8, 10],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', 'b2', 'b3', '4', 'b5', 'b6', 'b7'],
    characteristicIntervals: [1, 6],
  },
  {
    id: 'harmonic-minor',
    name: '和声小调',
    englishName: 'Harmonic Minor',
    quality: 'minor',
    tier: 'advanced',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', '2', 'b3', '4', '5', 'b6', '7'],
    characteristicIntervals: [11],
  },
  {
    id: 'melodic-minor',
    name: '旋律小调',
    englishName: 'Melodic Minor',
    quality: 'minor',
    tier: 'advanced',
    intervals: [0, 2, 3, 5, 7, 9, 11],
    letterSteps: [0, 1, 2, 3, 4, 5, 6],
    degreeLabels: ['R', '2', 'b3', '4', '5', '6', '7'],
    characteristicIntervals: [9, 11],
  },
];

export function getScaleById(id: ScaleId): ScaleDefinition {
  return SCALES.find((s) => s.id === id) ?? SCALES[0];
}

export function getScaleDegreeLabel(scaleDef: ScaleDefinition, semitonesFromRoot: number): string {
  const normalized = mod12(semitonesFromRoot);
  const idx = scaleDef.intervals.indexOf(normalized);
  if (idx >= 0) return scaleDef.degreeLabels[idx];
  return '';
}

export function getScalePositions(
  tuning: TuningPreset,
  rootPc: PitchClass,
  scaleDef: ScaleDefinition,
  maxFret = 24,
): FretPosition[] {
  const allowed = new Set<number>(scaleDef.intervals.map((i) => mod12(rootPc + i)));
  const positions: FretPosition[] = [];
  for (let s = 0; s < 6; s++) {
    const stringIndex = s as StringIndex;
    for (let fret = 0; fret <= maxFret; fret++) {
      const midi = getFretMidi(tuning, stringIndex, fret);
      const pitchClass = mod12(midi);
      if (allowed.has(pitchClass)) {
        positions.push({ stringIndex, fret, midi, pitchClass });
      }
    }
  }
  return positions;
}
