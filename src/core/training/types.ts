import type {
  CagedShapeName,
  ChordId,
  FretPosition,
  PitchClass,
  ProficiencyLevel,
  ScaleId,
  StringIndex,
  TuningPreset,
} from '../music/types';

export type DrillCategory = 'note' | 'interval' | 'chord' | 'scale';

export type InputMode = 'click' | 'mic';

export type NoteSubMode = 'find-fret' | 'name-note';

export type ScaleSubMode = 'characteristic' | 'fill-box';

export interface DrillConfig {
  category: DrillCategory;
  inputMode: InputMode;
  noteSubMode: NoteSubMode;
  scaleSubMode: ScaleSubMode;
  strings: StringIndex[];
  fretRange: [number, number];
  /** 允许出题的根音 id（如 'C', 'F', 'Bb'） */
  rootIds: string[];
  /** 音程题是否强制跨 3 弦–2 弦边界 */
  focusBStringShift: boolean;
  /** 音程题目标半音程列表 */
  intervalSemitones: number[];
  /** 和弦题类型列表 */
  chordIds: ChordId[];
  /** 音阶题类型列表 */
  scaleIds: ScaleId[];
  /** 单音题是否仅出自然音（屏蔽升降号） */
  onlyNaturalNotes?: boolean;
  /** 和弦题是否仅出原位把位（屏蔽转位） */
  onlyRootPosition?: boolean;
  /** 和弦把位偏好：全部 / 优先开放指法 / 仅可移动把位 / CAGED 同和弦多指型 */
  chordVoicingStyle?: 'all' | 'open' | 'movable' | 'caged';
  /** CAGED 和弦训练允许的指型 */
  cagedShapes?: CagedShapeName[];
  /** CAGED 和弦训练是否仅保留实用顺手把位（高把位 C/G 改用 4 弦精简把位） */
  cagedPracticalOnly?: boolean;
  /** CAGED 和弦训练出题节奏：同和弦串练 / 随机混抽 */
  cagedOrderMode?: 'chain' | 'random';
  /** CAGED 和弦训练是否预亮低音根音锚点 */
  cagedShowRootAnchor?: boolean;
  /** 每轮题数，0 表示无限 */
  questionCount: number;
  /** 单题倒计时秒数，0 表示不限时 */
  timeLimitSec: number;
  /** 是否开启智能薄弱加权抽题 */
  smartWeighted: boolean;
  /** 是否在答对时播放拨弦声音 */
  playSoundOnAnswer: boolean;
}

export interface DrillQuestion {
  id: string;
  category: DrillCategory;
  inputMode: InputMode;
  subMode: string;
  /** 关联的 SRS 记忆键（用于更新权重） */
  memoryKeys: string[];
  promptTitle: string;
  promptSubtitle: string;
  badgeText?: string;
  rootId: string;
  rootPc: PitchClass;
  preferFlat: boolean;
  /** 给定的参照锚点格（例如音程题根音、音阶盲填题根音、认音名题高亮格） */
  anchorPositions: FretPosition[];
  /** 点击模式下需要点亮的目标格 */
  targetPositions: FretPosition[];
  /** 认音名子模式下期望的音级（0..11）及规范显示名 */
  expectedPitchClass?: PitchClass;
  expectedNoteLabel?: string;
  /** 持琴麦克风模式下期望的绝对 MIDI 音高列表（和弦题按分解琶音逐音验证） */
  targetMidis: number[];
  /** 持琴和弦/多音题展示的逐音提示标签 */
  targetMidiLabels: string[];
  /** 建议指板聚焦的把位范围 */
  focusRange: [number, number];
  /** 提示信息（如 2 弦偏移提示、特征音说明） */
  hint?: string;
  /** 两级渐进提示：[一级推算口诀/锚点, 二级具体音名或范围线索] */
  hintSteps?: [string, string];
  /** 答错或跳过后展示的简短推算解析 */
  explanation?: string;
  /** 关联的乐理速解卡索引（可在答题中展开查看） */
  theoryRef?:
    | { kind: 'chord'; chordId: ChordId; rootId: string }
    | { kind: 'scale'; scaleId: ScaleId; rootId: string };
  /** 开放和弦需要静音的弦索引列表 */
  mutedStrings?: StringIndex[];
  /** 涉及的弦与品，用于单格热力图归因 */
  attributionCells: Array<{ stringIndex: StringIndex; fret: number }>;
}

export interface MemoryItemStats {
  key: string;
  attempts: number;
  correct: number;
  streak: number;
  totalResponseMs: number;
  lastResponseMs: number;
  easeFactor: number;
  intervalDays: number;
  dueAt: number;
  lastPracticedAt: number;
}

export interface SessionSummary {
  id: string;
  timestamp: number;
  category: DrillCategory;
  inputMode: InputMode;
  totalQuestions: number;
  correctCount: number;
  avgResponseMs: number;
  bestStreak: number;
  weakKeys: string[];
}

export type ColorTheme = 'dark' | 'light';

export type FontScale = 'standard' | 'large';

export type MobileOrientationMode = 'auto' | 'portrait' | 'landscape';

export interface CompletedTours {
  explore: boolean;
  practice: boolean;
  analytics: boolean;
}

export const DEFAULT_COMPLETED_TOURS: CompletedTours = {
  explore: false,
  practice: false,
  analytics: false,
};

export interface AppSettings {
  fretCount: 12 | 15 | 24;
  leftHanded: boolean;
  woodTheme: 'rosewood' | 'maple';
  currentTuningId: string;
  masterVolume: number;
  muted: boolean;
  noiseGate: number;
  bpm: number;
  beatsPerBar: 3 | 4 | 6;
  proficiencyLevel: ProficiencyLevel;
  hasCompletedOnboarding: boolean;
  completedTours: CompletedTours;
  colorTheme: ColorTheme;
  fontScale: FontScale;
  autoSwitchNewMic: boolean;
  autoStartMicOnPlug: boolean;
  lockMicDevice: boolean;
  preferredOutputDeviceId: string;
  mobileOrientation: MobileOrientationMode;
  collapsedCards: Record<string, boolean>;
}

export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  memoryStats: Record<string, MemoryItemStats>;
  sessions: SessionSummary[];
  settings: AppSettings;
  customTunings: TuningPreset[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  fretCount: 12,
  leftHanded: false,
  woodTheme: 'rosewood',
  currentTuningId: 'standard',
  masterVolume: 0.72,
  muted: false,
  noiseGate: 0.015,
  bpm: 80,
  beatsPerBar: 4,
  proficiencyLevel: 'beginner',
  hasCompletedOnboarding: false,
  completedTours: { ...DEFAULT_COMPLETED_TOURS },
  colorTheme: 'dark',
  fontScale: 'standard',
  autoSwitchNewMic: true,
  autoStartMicOnPlug: true,
  lockMicDevice: false,
  preferredOutputDeviceId: '',
  mobileOrientation: 'auto',
  collapsedCards: {},
};

export const DEFAULT_DRILL_CONFIG: DrillConfig = {
  category: 'note',
  inputMode: 'click',
  noteSubMode: 'find-fret',
  scaleSubMode: 'characteristic',
  strings: [0, 1, 2, 3, 4, 5],
  fretRange: [0, 12],
  rootIds: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'],
  focusBStringShift: false,
  intervalSemitones: [3, 4, 5, 7, 9, 10, 11],
  chordIds: ['maj', 'min', 'dim', 'maj7', 'm7', '7'],
  scaleIds: ['dorian', 'lydian', 'mixolydian', 'phrygian', 'minor-blues'],
  questionCount: 10,
  timeLimitSec: 0,
  smartWeighted: true,
  playSoundOnAnswer: true,
};
