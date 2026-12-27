import type { ProficiencyLevel } from '../music/types';
import { parseCellKey } from './srs';
import {
  DEFAULT_DRILL_CONFIG,
  type DrillConfig,
  type InputMode,
  type MemoryItemStats,
  type SessionSummary,
} from './types';

export interface DrillPack {
  id: string;
  tier: ProficiencyLevel;
  title: string;
  subtitle: string;
  badge: string;
  config: Partial<DrillConfig>;
}

export const DRILL_PACKS: readonly DrillPack[] = [
  // === L1 新手 ===
  {
    id: 'l1-open-strings',
    tier: 'beginner',
    title: '空弦音速记',
    subtitle: '先记牢 6 根空弦 E-A-D-G-B-E，是一切找音的锚点',
    badge: '单音 · 0 品',
    config: {
      category: 'note',
      noteSubMode: 'name-note',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 0],
      rootIds: ['C', 'G', 'D', 'A', 'E'],
      onlyNaturalNotes: true,
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l1-natural-0-5',
    tier: 'beginner',
    title: '0–5 品自然音定位',
    subtitle: '只练无升降号的 7 个自然音（CDEFGAB），打通入门品区',
    badge: '单音 · 自然音',
    config: {
      category: 'note',
      noteSubMode: 'find-fret',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 5],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F'],
      onlyNaturalNotes: true,
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l1-open-chords',
    tier: 'beginner',
    title: '经典开放和弦',
    subtitle: '聚焦 C / G / D / A / E / Am / Em / Dm 原位实用指法',
    badge: '和弦 · 开放',
    config: {
      category: 'chord',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 4],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F'],
      chordIds: ['maj', 'min'],
      onlyRootPosition: true,
      chordVoicingStyle: 'open',
      questionCount: 8,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l1-caged-starter',
    tier: 'beginner',
    title: 'CAGED 常用指型串联',
    subtitle: '同一和弦用 C / A / E 三大顺手指型沿指板串联，已预亮低音根音锚点',
    badge: '和弦 · CAGED入门',
    config: {
      category: 'chord',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 10],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F'],
      chordIds: ['maj', 'min'],
      onlyRootPosition: true,
      chordVoicingStyle: 'caged',
      cagedShapes: ['C', 'A', 'E'],
      cagedPracticalOnly: true,
      cagedOrderMode: 'chain',
      cagedShowRootAnchor: true,
      questionCount: 9,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l1-basic-intervals',
    tier: 'beginner',
    title: '入门三度与纯五度',
    subtitle: '建立大小三度（决定明暗）与纯五度的指板距离直觉',
    badge: '音程 · 0–5 品',
    config: {
      category: 'interval',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 5],
      focusBStringShift: false,
      intervalSemitones: [3, 4, 5, 7],
      questionCount: 10,
      timeLimitSec: 0,
    },
  },

  // === L2 进阶 ===
  {
    id: 'l2-all-12-notes',
    tier: 'intermediate',
    title: '全 12 品含升降号认音',
    subtitle: '覆盖全部 12 个音级与 0–12 品常用区域',
    badge: '单音 · 全音级',
    config: {
      category: 'note',
      noteSubMode: 'find-fret',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 12],
      rootIds: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
      onlyNaturalNotes: false,
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l2-intervals-bshift',
    tier: 'intermediate',
    title: '常用音程与跨 B 弦过渡',
    subtitle: '三/四/五/六/七度混合训练，逐步适应 3–2 弦偏移',
    badge: '音程 · 0–12 品',
    config: {
      category: 'interval',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 12],
      focusBStringShift: false,
      intervalSemitones: [3, 4, 5, 7, 9, 10, 11],
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l2-sevenths-color',
    tier: 'intermediate',
    title: '七和弦与挂留色彩',
    subtitle: '实战练熟 maj7 / m7 / 7 / sus2 / sus4 / add9 原位把位',
    badge: '和弦 · 色彩',
    config: {
      category: 'chord',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 12],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'],
      chordIds: ['maj7', 'm7', '7', 'sus2', 'sus4', 'add9'],
      onlyRootPosition: true,
      chordVoicingStyle: 'all',
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l2-caged-triad-seventh',
    tier: 'intermediate',
    title: 'CAGED 五指型三/七和弦串练',
    subtitle: '同一和弦串联全部顺手 CAGED 指型（含 4 弦高把位实用指法），盲填构建',
    badge: '和弦 · CAGED进阶',
    config: {
      category: 'chord',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 12],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'],
      chordIds: ['maj', 'min', '7', 'maj7', 'm7'],
      onlyRootPosition: true,
      chordVoicingStyle: 'caged',
      cagedShapes: ['C', 'A', 'G', 'E', 'D'],
      cagedPracticalOnly: true,
      cagedOrderMode: 'chain',
      cagedShowRootAnchor: false,
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l2-caged-pentatonic',
    tier: 'intermediate',
    title: 'CAGED 与五声/布鲁斯',
    subtitle: '按把位盒盲填大/小调、五声音阶与小调布鲁斯音阶',
    badge: '音阶 · 把位盒',
    config: {
      category: 'scale',
      scaleSubMode: 'fill-box',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 12],
      rootIds: ['C', 'G', 'D', 'A', 'E'],
      scaleIds: ['major', 'minor', 'major-pentatonic', 'minor-pentatonic', 'minor-blues'],
      questionCount: 8,
      timeLimitSec: 0,
    },
  },

  // === L3 高阶 ===
  {
    id: 'l3-bstring-hell',
    tier: 'advanced',
    title: '跨 3–2 弦 B 弦偏移专攻',
    subtitle: '强制跨越 G–B 弦大三度边界，固化 +1 品空间补偿肌肉记忆',
    badge: '音程 · 强制跨弦',
    config: {
      category: 'interval',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 15],
      focusBStringShift: true,
      intervalSemitones: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      questionCount: 12,
      timeLimitSec: 8,
    },
  },
  {
    id: 'l3-dim-aug-inversions',
    tier: 'advanced',
    title: '减/增/半减七与全转位',
    subtitle: '攻克 dim / aug / m7b5 / dim7 以及三和弦第一、第二转位',
    badge: '和弦 · 全转位',
    config: {
      category: 'chord',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 15],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'B'],
      chordIds: ['dim', 'aug', 'm7b5', 'dim7', 'maj', 'min'],
      onlyRootPosition: false,
      chordVoicingStyle: 'movable',
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l3-modes-sniper',
    tier: 'advanced',
    title: '教会调式特征音狙击',
    subtitle: '精准锁定 Dorian / Phrygian / Lydian / Mixolydian / Locrian 特征音',
    badge: '音阶 · 调式',
    config: {
      category: 'scale',
      scaleSubMode: 'characteristic',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 15],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'],
      scaleIds: ['dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian'],
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l3-minor-advanced',
    tier: 'advanced',
    title: '和声与旋律小调把位',
    subtitle: '掌握小调体系高阶导音与特征色音（b6-7 / 6-7）',
    badge: '音阶 · 进阶小调',
    config: {
      category: 'scale',
      scaleSubMode: 'characteristic',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 15],
      rootIds: ['A', 'D', 'E', 'G', 'C', 'F#'],
      scaleIds: ['harmonic-minor', 'melodic-minor'],
      questionCount: 10,
      timeLimitSec: 0,
    },
  },
  {
    id: 'l3-caged-12keys-blind',
    tier: 'advanced',
    title: 'CAGED 十二调高把位盲抽',
    subtitle: '12 调大/小/七和弦跨 0–15 品随机混抽全部实用 CAGED 指型，无根音锚点',
    badge: '和弦 · CAGED高阶',
    config: {
      category: 'chord',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 15],
      rootIds: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
      chordIds: ['maj', 'min', '7', 'maj7', 'm7'],
      onlyRootPosition: true,
      chordVoicingStyle: 'caged',
      cagedShapes: ['C', 'A', 'G', 'E', 'D'],
      cagedPracticalOnly: true,
      cagedOrderMode: 'random',
      cagedShowRootAnchor: false,
      questionCount: 12,
      timeLimitSec: 0,
    },
  },
];

export function getPacksForTier(tier: ProficiencyLevel): DrillPack[] {
  return DRILL_PACKS.filter((p) => p.tier === tier);
}

export function buildPackConfig(
  pack: DrillPack,
  inputMode: InputMode,
  baseConfig: DrillConfig = DEFAULT_DRILL_CONFIG,
): DrillConfig {
  return {
    ...baseConfig,
    ...pack.config,
    inputMode,
    smartWeighted: true,
  };
}

export function getDefaultDrillConfigForTier(
  tier: ProficiencyLevel,
  inputMode: InputMode = 'click',
): DrillConfig {
  if (tier === 'beginner') {
    return {
      ...DEFAULT_DRILL_CONFIG,
      category: 'note',
      inputMode,
      noteSubMode: 'find-fret',
      scaleSubMode: 'fill-box',
      fretRange: [0, 5],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F'],
      focusBStringShift: false,
      intervalSemitones: [3, 4, 5, 7],
      chordIds: ['maj', 'min', '5'],
      scaleIds: ['major', 'minor', 'major-pentatonic', 'minor-pentatonic'],
      onlyNaturalNotes: true,
      onlyRootPosition: true,
      chordVoicingStyle: 'open',
      cagedShapes: ['C', 'A', 'E'],
      cagedPracticalOnly: true,
      cagedOrderMode: 'chain',
      cagedShowRootAnchor: true,
      questionCount: 10,
      timeLimitSec: 0,
    };
  }
  if (tier === 'intermediate') {
    return {
      ...DEFAULT_DRILL_CONFIG,
      category: 'chord',
      inputMode,
      noteSubMode: 'find-fret',
      scaleSubMode: 'fill-box',
      fretRange: [0, 12],
      rootIds: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'],
      focusBStringShift: false,
      intervalSemitones: [3, 4, 5, 7, 9, 10, 11],
      chordIds: ['maj', 'min', 'sus2', 'sus4', 'add9', 'maj7', 'm7', '7'],
      scaleIds: ['major', 'minor', 'major-pentatonic', 'minor-pentatonic', 'minor-blues'],
      onlyNaturalNotes: false,
      onlyRootPosition: true,
      chordVoicingStyle: 'all',
      cagedShapes: ['C', 'A', 'G', 'E', 'D'],
      cagedPracticalOnly: true,
      cagedOrderMode: 'chain',
      cagedShowRootAnchor: false,
      questionCount: 10,
      timeLimitSec: 0,
    };
  }
  return {
    ...DEFAULT_DRILL_CONFIG,
    inputMode,
    onlyNaturalNotes: false,
    onlyRootPosition: false,
    chordVoicingStyle: 'movable',
    cagedShapes: ['C', 'A', 'G', 'E', 'D'],
    cagedPracticalOnly: true,
    cagedOrderMode: 'random',
    cagedShowRootAnchor: false,
    chordIds: ['maj', 'min', 'dim', 'aug', 'maj7', 'm7', '7', 'm7b5', 'dim7'],
    scaleIds: ['dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian', 'harmonic-minor', 'melodic-minor'],
  };
}

export interface TierMilestone {
  label: string;
  current: number;
  target: number;
  done: boolean;
}

export interface TierReadiness {
  percent: number;
  readyForNext: boolean;
  nextTier: ProficiencyLevel | null;
  summary: string;
  milestones: TierMilestone[];
}

function isMastered(stat: MemoryItemStats | undefined): boolean {
  if (!stat || stat.attempts < 2) return false;
  return stat.correct / stat.attempts >= 0.8;
}

/** 基于本地 SRS 记录评估当前档位的熟练进度与升档建议 */
export function computeTierReadiness(
  tier: ProficiencyLevel,
  memoryStats: Record<string, MemoryItemStats>,
  sessions: SessionSummary[],
): TierReadiness {
  const entries = Object.values(memoryStats);

  if (tier === 'beginner') {
    const masteredLowCells = entries.filter((s) => {
      const parsed = parseCellKey(s.key);
      return parsed !== null && parsed.fret <= 5 && isMastered(s);
    }).length;
    const completedSessions = sessions.length;
    const nonNoteCorrect = entries
      .filter((s) => s.key.startsWith('ch:') || s.key.startsWith('iv:'))
      .reduce((acc, s) => acc + s.correct, 0);

    const cellDone = masteredLowCells >= 12;
    const practiceDone = completedSessions >= 3 || nonNoteCorrect >= 12;
    const pct1 = Math.min(1, masteredLowCells / 12);
    const pct2 = Math.min(1, Math.max(completedSessions / 3, nonNoteCorrect / 12));
    const percent = Math.round(((pct1 + pct2) / 2) * 100);
    const readyForNext = cellDone && practiceDone;

    return {
      percent,
      readyForNext,
      nextTier: 'intermediate',
      summary: readyForNext
        ? '已达到 L1 启蒙毕业标准，建议升入 L2 进阶解锁全 12 品、七和弦与 CAGED。'
        : '完成以下两项指标即可建议升入 L2 进阶（也可随时在顶栏自由切换）。',
      milestones: [
        { label: '0–5 品掌握品格', current: Math.min(12, masteredLowCells), target: 12, done: cellDone },
        {
          label: '完成训练轮次（或基础音程/和弦答对 12 题）',
          current: Math.min(3, completedSessions),
          target: 3,
          done: practiceDone,
        },
      ],
    };
  }

  if (tier === 'intermediate') {
    const masteredCells = entries.filter((s) => {
      const parsed = parseCellKey(s.key);
      return parsed !== null && parsed.fret <= 12 && isMastered(s);
    }).length;
    const masteredTheory = entries.filter(
      (s) => (s.key.startsWith('ch:') || s.key.startsWith('iv:')) && isMastered(s),
    ).length;

    const cellDone = masteredCells >= 24;
    const theoryDone = masteredTheory >= 8;
    const pct1 = Math.min(1, masteredCells / 24);
    const pct2 = Math.min(1, masteredTheory / 8);
    const percent = Math.round(((pct1 + pct2) / 2) * 100);
    const readyForNext = cellDone && theoryDone;

    return {
      percent,
      readyForNext,
      nextTier: 'advanced',
      summary: readyForNext
        ? '已达到 L2 进阶标准，建议升入 L3 高阶攻克增减和弦、转位与教会调式。'
        : '巩固 0–12 品指板与音程/和弦掌握度，即可平滑进入 L3 高阶。',
      milestones: [
        { label: '0–12 品掌握品格', current: Math.min(24, masteredCells), target: 24, done: cellDone },
        { label: '掌握音程/和弦条目', current: Math.min(8, masteredTheory), target: 8, done: theoryDone },
      ],
    };
  }

  const totalMastered = entries.filter((s) => {
    const parsed = parseCellKey(s.key);
    return parsed !== null && parsed.fret <= 12 && isMastered(s);
  }).length;
  const totalCellsTarget = 78;
  const percent = Math.min(100, Math.round((totalMastered / totalCellsTarget) * 100));

  return {
    percent,
    readyForNext: false,
    nextTier: null,
    summary: '当前为最高自由档位，全量乐理与参数已解锁。持续通过 SRS 薄弱专攻清零红色盲区。',
    milestones: [
      { label: '0–12 品总覆盖掌握', current: Math.min(totalCellsTarget, totalMastered), target: totalCellsTarget, done: totalMastered >= totalCellsTarget },
      { label: '历史累计训练轮次', current: sessions.length, target: 10, done: sessions.length >= 10 },
    ],
  };
}
