import { ROOT_SPECS } from './notes';
import { CHORDS } from './chords';
import { SCALES } from './scales';
import type {
  ChordDefinition,
  ChordId,
  DiatonicChordMode,
  ProficiencyLevel,
  RootSpec,
  ScaleDefinition,
  ScaleId,
  SystemViewMode,
} from './types';

export interface ProficiencyMeta {
  id: ProficiencyLevel;
  code: string;
  label: string;
  shortLabel: string;
  badgeClass: string;
  summary: string;
  highlights: readonly string[];
}

export const TIER_ORDER: Record<ProficiencyLevel, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
};

export const PROFICIENCY_LEVELS: readonly ProficiencyMeta[] = [
  {
    id: 'beginner',
    code: 'L1',
    label: 'L1 启蒙新手',
    shortLabel: '新手',
    badgeClass: 'tier-badge-beginner',
    summary: '屏蔽复杂术语与升降号干扰，建立空弦、自然音、开放和弦与简谱直觉',
    highlights: [
      '空弦与 0–5 品自然音（暂隐升降号）',
      '经典开放和弦（C/G/D/A/E/Am/Em/Dm）与强力和弦',
      '自然大小调、五声音阶与简谱级数桥接（R = 1）',
      '默认展开乐理速解卡与两级推算提示',
    ],
  },
  {
    id: 'intermediate',
    code: 'L2',
    label: 'L2 进阶演奏',
    shortLabel: '进阶',
    badgeClass: 'tier-badge-intermediate',
    summary: '打通全 12 品音名、常用音程、七和弦/挂留色彩与 CAGED 把位连接',
    highlights: [
      '全 12 品含升降号认音与等音规范',
      '加入 sus2 / sus4 / add9 / maj7 / m7 / 7 与和弦转位',
      '解锁小调布鲁斯音阶与 CAGED 五把位体系',
      '引入 3 弦–2 弦跨弦偏移提示与常用音程训练',
    ],
  },
  {
    id: 'advanced',
    code: 'L3',
    label: 'L3 高阶专业',
    shortLabel: '高阶',
    badgeClass: 'tier-badge-advanced',
    summary: '全量专业乐理与高密度无干扰刷题界面，攻克减/增和弦、教会调式与 3NPS',
    highlights: [
      '解锁 dim / aug / m7b5 / dim7 与三和弦全转位',
      '解锁 5 种教会调式、和声小调、旋律小调与 3NPS',
      '强制跨 3–2 弦 B 弦偏移专项与全 24 品自由参数',
      '速解卡默认折叠、答错快速切题不打断刷题流',
    ],
  },
];

const BEGINNER_ROOT_IDS = new Set(['C', 'G', 'D', 'A', 'E', 'F', 'B']);

export function getProficiencyMeta(level: ProficiencyLevel): ProficiencyMeta {
  return PROFICIENCY_LEVELS.find((l) => l.id === level) ?? PROFICIENCY_LEVELS[0];
}

export function isValidProficiencyLevel(val: unknown): val is ProficiencyLevel {
  return val === 'beginner' || val === 'intermediate' || val === 'advanced';
}

export function isTierUnlocked(itemTier: ProficiencyLevel, currentTier: ProficiencyLevel): boolean {
  return TIER_ORDER[itemTier] <= TIER_ORDER[currentTier];
}

export function getRootsForTier(tier: ProficiencyLevel): RootSpec[] {
  if (tier === 'beginner') {
    return ROOT_SPECS.filter((r) => BEGINNER_ROOT_IDS.has(r.id));
  }
  return ROOT_SPECS;
}

export function getScalesForTier(tier: ProficiencyLevel): ScaleDefinition[] {
  return SCALES.filter((s) => isTierUnlocked(s.tier, tier));
}

export function getChordsForTier(tier: ProficiencyLevel): ChordDefinition[] {
  return CHORDS.filter((c) => isTierUnlocked(c.tier, tier));
}

export function getSystemModesForTier(tier: ProficiencyLevel): SystemViewMode[] {
  if (tier === 'beginner') return ['full'];
  if (tier === 'intermediate') return ['full', 'caged'];
  return ['full', 'caged', '3nps'];
}

export interface ExploreTierClampInput {
  rootId: string;
  scaleId: ScaleId;
  systemMode: SystemViewMode;
  overlayChordId: ChordId;
  labelMode: 'note' | 'jianpu' | 'degree' | 'note-jianpu' | 'both';
  diatonicChordMode?: DiatonicChordMode;
}

/** 切换能力档位时，将探索页中超出当前档位范围的选择平滑收敛到合法默认值 */
export function getExploreDefaultsForTier(
  tier: ProficiencyLevel,
  current: ExploreTierClampInput,
): Partial<ExploreTierClampInput> & { overlayVoicingIndex?: number } {
  const allowedRoots = getRootsForTier(tier);
  const allowedScales = getScalesForTier(tier);
  const allowedChords = getChordsForTier(tier);
  const allowedModes = getSystemModesForTier(tier);

  const next: Partial<ExploreTierClampInput> & { overlayVoicingIndex?: number } = {};

  if (!allowedRoots.some((r) => r.id === current.rootId)) {
    next.rootId = allowedRoots[0]?.id ?? 'C';
    next.overlayVoicingIndex = 0;
  }
  if (!allowedScales.some((s) => s.id === current.scaleId)) {
    next.scaleId = allowedScales[0]?.id ?? 'major';
  }
  if (!allowedChords.some((c) => c.id === current.overlayChordId)) {
    next.overlayChordId = allowedChords[0]?.id ?? 'maj';
    next.overlayVoicingIndex = 0;
  }
  if (!allowedModes.includes(current.systemMode)) {
    next.systemMode = allowedModes[0] ?? 'full';
  }
  if (tier === 'beginner' && (current.labelMode === 'degree' || current.labelMode === 'both')) {
    next.labelMode = 'note-jianpu';
  }
  if (tier === 'beginner' && current.diatonicChordMode === 'seventh') {
    next.diatonicChordMode = 'triad';
  }
  return next;
}
