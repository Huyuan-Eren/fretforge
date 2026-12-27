import type {
  ChordDefinition,
  FretPosition,
  PitchClass,
  RootSpec,
  ScaleDefinition,
  StringIndex,
  TuningPreset,
} from './types';

export const NATURAL_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export const NATURAL_SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;
export const NATURAL_PITCH_CLASSES = new Set<PitchClass>([0, 2, 4, 5, 7, 9, 11]);

export function isNaturalPitchClass(pc: PitchClass): boolean {
  return NATURAL_PITCH_CLASSES.has(pc);
}

/** 将国际度数标签转换为简谱级数记号（R -> 1, 9 -> 2，保留升降变音） */
export function degreeToJianpu(degreeLabel: string): string {
  if (degreeLabel === 'R') return '1';
  if (degreeLabel === '9') return '2';
  return degreeLabel;
}

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/**
 * 常用调性主音表（覆盖全部 12 音级，并提供 F# 与 Gb 等音切换）。
 * preferFlat 遵循五度圈标准调号习惯。
 */
export const ROOT_SPECS: RootSpec[] = [
  { id: 'C', pitchClass: 0, letterIndex: 0, accidental: 0, label: 'C', preferFlat: false },
  { id: 'Db', pitchClass: 1, letterIndex: 1, accidental: -1, label: 'Db', preferFlat: true },
  { id: 'D', pitchClass: 2, letterIndex: 1, accidental: 0, label: 'D', preferFlat: false },
  { id: 'Eb', pitchClass: 3, letterIndex: 2, accidental: -1, label: 'Eb', preferFlat: true },
  { id: 'E', pitchClass: 4, letterIndex: 2, accidental: 0, label: 'E', preferFlat: false },
  { id: 'F', pitchClass: 5, letterIndex: 3, accidental: 0, label: 'F', preferFlat: true },
  { id: 'F#', pitchClass: 6, letterIndex: 3, accidental: 1, label: 'F#', preferFlat: false },
  { id: 'Gb', pitchClass: 6, letterIndex: 4, accidental: -1, label: 'Gb', preferFlat: true },
  { id: 'G', pitchClass: 7, letterIndex: 4, accidental: 0, label: 'G', preferFlat: false },
  { id: 'Ab', pitchClass: 8, letterIndex: 5, accidental: -1, label: 'Ab', preferFlat: true },
  { id: 'A', pitchClass: 9, letterIndex: 5, accidental: 0, label: 'A', preferFlat: false },
  { id: 'Bb', pitchClass: 10, letterIndex: 6, accidental: -1, label: 'Bb', preferFlat: true },
  { id: 'B', pitchClass: 11, letterIndex: 6, accidental: 0, label: 'B', preferFlat: false },
];

/** 12 音级默认规范主音（无重复 pitchClass，用于训练键盘与快速映射） */
export const CANONICAL_12_ROOTS: RootSpec[] = ROOT_SPECS.filter((r) => r.id !== 'Gb');

export function mod12(n: number): PitchClass {
  return (((n % 12) + 12) % 12) as PitchClass;
}

export function getRootSpecById(id: string): RootSpec {
  return ROOT_SPECS.find((r) => r.id === id) ?? ROOT_SPECS[0];
}

export function getRootSpecByPitchClass(pc: PitchClass, preferFlat = false): RootSpec {
  const candidates = ROOT_SPECS.filter((r) => r.pitchClass === pc);
  if (candidates.length === 1) return candidates[0];
  return candidates.find((r) => r.preferFlat === preferFlat) ?? candidates[0];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidiFloat(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function getFretMidi(tuning: TuningPreset, stringIndex: StringIndex, fret: number): number {
  return tuning.stringsMidi[stringIndex] + fret;
}

export function makePositionKey(stringIndex: StringIndex, fret: number): string {
  return `s${stringIndex}:f${fret}`;
}

export function buildFretboardGrid(tuning: TuningPreset, maxFret = 24): FretPosition[][] {
  const grid: FretPosition[][] = [];
  for (let s = 0; s < 6; s++) {
    const stringIndex = s as StringIndex;
    const row: FretPosition[] = [];
    for (let fret = 0; fret <= maxFret; fret++) {
      const midi = getFretMidi(tuning, stringIndex, fret);
      row.push({
        stringIndex,
        fret,
        midi,
        pitchClass: mod12(midi),
      });
    }
    grid.push(row);
  }
  return grid;
}

/** 通用 MIDI 音名格式化（自由单音、调音表、调弦显示） */
export function formatMidiNoteName(midi: number, preferFlat = false): string {
  const pc = mod12(midi);
  const octave = Math.floor(midi / 12) - 1;
  const name = preferFlat ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
  return `${name}${octave}`;
}

export function formatPitchClass(pc: PitchClass, preferFlat = false): string {
  return preferFlat ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
}

/**
 * 依据指定自然音字母索引（0=C..6=B）和目标音级（0..11）计算规范等音拼写。
 * 例：letterIndex=6 (B), targetPc=10 => 'Bb'；letterIndex=2 (E), targetPc=5 => 'E#'
 */
export function spellNoteForLetter(letterIndex: number, targetPc: PitchClass): string {
  const idx = ((letterIndex % 7) + 7) % 7;
  const naturalPc = NATURAL_SEMITONES[idx];
  let delta = targetPc - naturalPc;
  if (delta > 6) delta -= 12;
  if (delta < -6) delta += 12;

  const letter = NATURAL_LETTERS[idx];
  if (delta === 0) return letter;
  if (delta === 1) return `${letter}#`;
  if (delta === -1) return `${letter}b`;
  if (delta === 2) return `${letter}##`;
  if (delta === -2) return `${letter}bb`;
  return SHARP_NAMES[targetPc];
}

/**
 * 按音阶定义严格推导每个音阶音级的等音拼写。
 * 7 音自然音阶/教会调式保证 C-D-E-F-G-A-B 七个字母各出现一次。
 */
export function spellScaleNotes(rootSpec: RootSpec, scaleDef: ScaleDefinition): Map<PitchClass, string> {
  const map = new Map<PitchClass, string>();
  for (let i = 0; i < scaleDef.intervals.length; i++) {
    const interval = scaleDef.intervals[i];
    const pc = mod12(rootSpec.pitchClass + interval);
    const letterIdx = (rootSpec.letterIndex + scaleDef.letterSteps[i]) % 7;
    map.set(pc, spellNoteForLetter(letterIdx, pc));
  }
  return map;
}

/**
 * 按和弦定义严格推导每个组成音的等音拼写（1->0, 3->2, 5->4, 7->6 字母步进）。
 */
export function spellChordNotes(rootSpec: RootSpec, chordDef: ChordDefinition): Map<PitchClass, string> {
  const map = new Map<PitchClass, string>();
  for (let i = 0; i < chordDef.intervals.length; i++) {
    const interval = chordDef.intervals[i];
    const pc = mod12(rootSpec.pitchClass + interval);
    const letterIdx = (rootSpec.letterIndex + chordDef.letterSteps[i]) % 7;
    map.set(pc, spellNoteForLetter(letterIdx, pc));
  }
  return map;
}
