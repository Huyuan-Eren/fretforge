export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type MidiNote = number;

/**
 * 弦索引约定（全局唯一基准）：
 * 0 = 1 弦（高音 E4，横向指板最上方）
 * 5 = 6 弦（低音 E2，横向指板最下方）
 */
export type StringIndex = 0 | 1 | 2 | 3 | 4 | 5;

export type AccidentalStyle = 'sharp' | 'flat';

export type ProficiencyLevel = 'beginner' | 'intermediate' | 'advanced';

export type IntervalRole = 'root' | 'third' | 'fifth' | 'seventh' | 'extension';

export interface RootSpec {
  id: string;
  pitchClass: PitchClass;
  /** C=0, D=1, E=2, F=3, G=4, A=5, B=6 */
  letterIndex: number;
  accidental: -1 | 0 | 1;
  label: string;
  preferFlat: boolean;
}

export interface TuningPreset {
  id: string;
  name: string;
  /** 索引 0 = 1 弦（高音），索引 5 = 6 弦（低音） */
  stringsMidi: [number, number, number, number, number, number];
  isCustom?: boolean;
}

export interface FretPosition {
  stringIndex: StringIndex;
  fret: number;
  midi: MidiNote;
  pitchClass: PitchClass;
}

export interface IntervalInfo {
  semitones: number;
  short: string;
  chineseName: string;
  role: IntervalRole;
  colorVar: string;
}

export type ScaleId =
  | 'major'
  | 'minor'
  | 'major-pentatonic'
  | 'minor-pentatonic'
  | 'minor-blues'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'locrian'
  | 'harmonic-minor'
  | 'melodic-minor';

export interface ScaleDefinition {
  id: ScaleId;
  name: string;
  englishName: string;
  quality: 'major' | 'minor' | 'diminished';
  tier: ProficiencyLevel;
  /** 相对于根音的半音数组（含 0） */
  intervals: number[];
  /** 每个音阶音对应的自然音字母步进（相对于根音字母，0..6） */
  letterSteps: number[];
  /** 度数简写标签，与 intervals 等长 */
  degreeLabels: string[];
  /** 调式特征音半音程（用于高亮与特征音狙击训练） */
  characteristicIntervals: number[];
}

export type ChordId =
  | 'maj'
  | 'min'
  | '5'
  | 'sus2'
  | 'sus4'
  | 'add9'
  | 'dim'
  | 'aug'
  | 'maj7'
  | 'm7'
  | '7'
  | 'm7b5'
  | 'dim7'
  | 'mMaj7'
  | 'maj7#5';

export interface ChordDefinition {
  id: ChordId;
  name: string;
  symbol: string;
  isTriad: boolean;
  voicingType: 'power' | 'triad' | 'tetrad';
  tier: ProficiencyLevel;
  intervals: number[];
  letterSteps: number[];
  degreeLabels: string[];
}

export interface ChordVoicing {
  id: string;
  chordId: ChordId;
  rootPc: PitchClass;
  inversion: 0 | 1 | 2 | 3;
  inversionLabel: string;
  stringGroupLabel: string;
  positions: FretPosition[];
  minFret: number;
  maxFret: number;
  frettedSpan: number;
  isOpenShape?: boolean;
  mutedStrings?: StringIndex[];
  fingerHint?: string;
  cagedShape?: CagedShapeName;
  playability?: CagedPlayability;
  rootStringIndex?: StringIndex;
}

export type CagedPlayability = 'open' | 'practical' | 'stretch';

export type CagedShapeName = 'C' | 'A' | 'G' | 'E' | 'D';

export type SystemViewMode = 'full' | 'caged' | '3nps';

export interface CagedPattern {
  shape: CagedShapeName;
  anchorFret: number;
  minFret: number;
  maxFret: number;
  positions: FretPosition[];
  /** 和弦骨架位置键（格式 `s${stringIndex}:f${fret}`） */
  chordSkeletonKeys: string[];
}

export interface NPSPattern {
  index: number;
  label: string;
  minFret: number;
  maxFret: number;
  positions: FretPosition[];
  degreeLabel: string;
}

export interface NPSResult {
  fallbackMode: '3nps' | '2nps';
  notice?: string;
  patterns: NPSPattern[];
}

export type DiatonicChordMode = 'triad' | 'seventh';

export type HarmonicFunction = 'T' | 'SD' | 'D';

export interface DiatonicChordEntry {
  degreeIndex: number; // 0..6
  degreeNumber: number; // 1..7
  scaleDegreeLabel: string; // e.g. 'R', '2', 'b3', '#4', 'b7'
  roman: string; // e.g. 'I', 'ii', 'vii°', 'V7', 'bIII+maj7'
  rootSpec: RootSpec;
  chordId: ChordId;
  chordDef: ChordDefinition;
  chordLabel: string; // e.g. 'Dm', 'Bdim', 'Cmaj7', 'Am(maj7)'
  chordNotes: string[]; // strictly spelled note names
  harmonicFunction: HarmonicFunction;
  functionLabel: string; // '主功能' | '下属功能' | '属功能'
  beginnerTag: string; // plain-Chinese feel/role tag
  derivationText: string; // 1-sentence derivation from scale degrees
  isTensionRare: boolean; // true for dim / aug / m7b5 / dim7
  containsCharacteristicNote: boolean;
  characteristicNoteNames: string[];
}

export interface DiatonicScaleContext {
  keyRootSpec: RootSpec;
  requestedScale: ScaleDefinition;
  sourceScale: ScaleDefinition;
  mode: DiatonicChordMode;
  isMappedFromParent: boolean;
  mappingNotice?: string;
  chords: DiatonicChordEntry[];
}

export interface ProgressionPreset {
  id: string;
  name: string;
  numeralHint: string; // e.g. '1-5-6-4' or 'i-IV'
  degrees: number[]; // 0-based degree indices
  minTier: ProficiencyLevel;
}
