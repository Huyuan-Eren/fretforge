import type {
  CagedShapeName,
  ChordDefinition,
  ChordId,
  ChordVoicing,
  FretPosition,
  PitchClass,
  StringIndex,
  TuningPreset,
} from './types';
import { getFretMidi, mod12 } from './notes';
import { generateCagedChordVoicings, getOpenChordVoicings } from './openChords';

export const CHORDS: readonly ChordDefinition[] = [
  {
    id: 'maj',
    name: '大三和弦',
    symbol: '',
    isTriad: true,
    voicingType: 'triad',
    tier: 'beginner',
    intervals: [0, 4, 7],
    letterSteps: [0, 2, 4],
    degreeLabels: ['R', '3', '5'],
  },
  {
    id: 'min',
    name: '小三和弦',
    symbol: 'm',
    isTriad: true,
    voicingType: 'triad',
    tier: 'beginner',
    intervals: [0, 3, 7],
    letterSteps: [0, 2, 4],
    degreeLabels: ['R', 'b3', '5'],
  },
  {
    id: '5',
    name: '强力和弦',
    symbol: '5',
    isTriad: false,
    voicingType: 'power',
    tier: 'beginner',
    intervals: [0, 7],
    letterSteps: [0, 4],
    degreeLabels: ['R', '5'],
  },
  {
    id: 'sus2',
    name: '挂二和弦',
    symbol: 'sus2',
    isTriad: true,
    voicingType: 'triad',
    tier: 'intermediate',
    intervals: [0, 2, 7],
    letterSteps: [0, 1, 4],
    degreeLabels: ['R', '2', '5'],
  },
  {
    id: 'sus4',
    name: '挂四和弦',
    symbol: 'sus4',
    isTriad: true,
    voicingType: 'triad',
    tier: 'intermediate',
    intervals: [0, 5, 7],
    letterSteps: [0, 3, 4],
    degreeLabels: ['R', '4', '5'],
  },
  {
    id: 'add9',
    name: '加九和弦',
    symbol: 'add9',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'intermediate',
    intervals: [0, 4, 7, 2],
    letterSteps: [0, 2, 4, 1],
    degreeLabels: ['R', '3', '5', '9'],
  },
  {
    id: 'maj7',
    name: '大七和弦',
    symbol: 'maj7',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'intermediate',
    intervals: [0, 4, 7, 11],
    letterSteps: [0, 2, 4, 6],
    degreeLabels: ['R', '3', '5', '7'],
  },
  {
    id: 'm7',
    name: '小七和弦',
    symbol: 'm7',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'intermediate',
    intervals: [0, 3, 7, 10],
    letterSteps: [0, 2, 4, 6],
    degreeLabels: ['R', 'b3', '5', 'b7'],
  },
  {
    id: '7',
    name: '属七和弦',
    symbol: '7',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'intermediate',
    intervals: [0, 4, 7, 10],
    letterSteps: [0, 2, 4, 6],
    degreeLabels: ['R', '3', '5', 'b7'],
  },
  {
    id: 'dim',
    name: '减三和弦',
    symbol: 'dim',
    isTriad: true,
    voicingType: 'triad',
    tier: 'advanced',
    intervals: [0, 3, 6],
    letterSteps: [0, 2, 4],
    degreeLabels: ['R', 'b3', 'b5'],
  },
  {
    id: 'aug',
    name: '增三和弦',
    symbol: 'aug',
    isTriad: true,
    voicingType: 'triad',
    tier: 'advanced',
    intervals: [0, 4, 8],
    letterSteps: [0, 2, 4],
    degreeLabels: ['R', '3', '#5'],
  },
  {
    id: 'm7b5',
    name: '半减七和弦',
    symbol: 'm7b5',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'advanced',
    intervals: [0, 3, 6, 10],
    letterSteps: [0, 2, 4, 6],
    degreeLabels: ['R', 'b3', 'b5', 'b7'],
  },
  {
    id: 'dim7',
    name: '减七和弦',
    symbol: 'dim7',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'advanced',
    intervals: [0, 3, 6, 9],
    letterSteps: [0, 2, 4, 6],
    degreeLabels: ['R', 'b3', 'b5', 'bb7'],
  },
  {
    id: 'mMaj7',
    name: '小大七和弦',
    symbol: 'm(maj7)',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'advanced',
    intervals: [0, 3, 7, 11],
    letterSteps: [0, 2, 4, 6],
    degreeLabels: ['R', 'b3', '5', '7'],
  },
  {
    id: 'maj7#5',
    name: '增大七和弦',
    symbol: 'maj7#5',
    isTriad: false,
    voicingType: 'tetrad',
    tier: 'advanced',
    intervals: [0, 4, 8, 11],
    letterSteps: [0, 2, 4, 6],
    degreeLabels: ['R', '3', '#5', '7'],
  },
];

export const POWER_STRING_GROUPS: readonly [StringIndex, StringIndex][] = [
  [5, 4],
  [4, 3],
  [3, 2],
];

const POWER_OCTAVE_STRING_GROUPS: readonly [StringIndex, StringIndex, StringIndex][] = [
  [5, 4, 3],
  [4, 3, 2],
];

export const TRIAD_STRING_GROUPS: readonly [StringIndex, StringIndex, StringIndex][] = [
  [0, 1, 2],
  [1, 2, 3],
  [2, 3, 4],
  [3, 4, 5],
];

const SEVENTH_STRING_GROUPS: readonly [StringIndex, StringIndex, StringIndex, StringIndex][] = [
  [0, 1, 2, 3],
  [1, 2, 3, 4],
  [2, 3, 4, 5],
  [0, 1, 2, 4],
  [1, 2, 3, 5],
];

const INVERSION_LABELS = ['原位', '第一转位', '第二转位', '第三转位'] as const;

export function getChordById(id: ChordId): ChordDefinition {
  return CHORDS.find((c) => c.id === id) ?? CHORDS[0];
}

export function getChordPitchClasses(rootPc: PitchClass, chordDef: ChordDefinition): PitchClass[] {
  return chordDef.intervals.map((i) => mod12(rootPc + i));
}

function stringGroupLabel(strings: readonly StringIndex[]): string {
  const sorted = [...strings].sort((a, b) => a - b);
  return `${sorted.map((s) => s + 1).join('-')}弦`;
}

function computeSpan(frets: number[]): { minFret: number; maxFret: number; frettedSpan: number } {
  const minFret = Math.min(...frets);
  const maxFret = Math.max(...frets);
  const fretted = frets.filter((f) => f > 0);
  const frettedSpan = fretted.length > 0 ? Math.max(...fretted) - Math.min(...fretted) : 0;
  return { minFret, maxFret, frettedSpan };
}

/**
 * 动态搜索相邻三弦组（1-2-3 / 2-3-4 / 3-4-5 / 4-5-6）上的三和弦把位与转位。
 * 保证低音弦严格匹配转位音级，且非空弦手掌跨度 <= 4 品。
 */
export function generateTriadVoicings(
  tuning: TuningPreset,
  rootPc: PitchClass,
  chordDef: ChordDefinition,
  maxFret = 18,
  stringGroups: readonly [StringIndex, StringIndex, StringIndex][] = TRIAD_STRING_GROUPS,
): ChordVoicing[] {
  if (!chordDef.isTriad) return [];
  const targetPcs = getChordPitchClasses(rootPc, chordDef);
  const targetSet = new Set<PitchClass>(targetPcs);
  const results: ChordVoicing[] = [];
  const seen = new Set<string>();

  for (const group of stringGroups) {
    // 按低音弦 -> 高音弦排序（stringIndex 降序）
    const ordered = [...group].sort((a, b) => b - a);
    const [bassStr, midStr, topStr] = ordered;

    for (let inv = 0 as 0 | 1 | 2; inv <= 2; inv = (inv + 1) as 0 | 1 | 2) {
      const bassPc = targetPcs[inv];
      const candidatesBass: number[] = [];
      for (let f = 0; f <= maxFret; f++) {
        if (mod12(getFretMidi(tuning, bassStr, f)) === bassPc) {
          candidatesBass.push(f);
        }
      }

      for (const bf of candidatesBass) {
        const minSearch = Math.max(0, bf - 4);
        const maxSearch = Math.min(maxFret, bf + 4);
        for (let mf = minSearch; mf <= maxSearch; mf++) {
          const mMidi = getFretMidi(tuning, midStr, mf);
          const mPc = mod12(mMidi);
          if (!targetSet.has(mPc) || mPc === bassPc) continue;

          const remainingPc = targetPcs.find((p) => p !== bassPc && p !== mPc);
          if (remainingPc === undefined) continue;

          for (let tf = minSearch; tf <= maxSearch; tf++) {
            const tMidi = getFretMidi(tuning, topStr, tf);
            if (mod12(tMidi) !== remainingPc) continue;

            const spanInfo = computeSpan([bf, mf, tf]);
            if (spanInfo.frettedSpan > 4) continue;

            const positions: FretPosition[] = [
              { stringIndex: bassStr, fret: bf, midi: getFretMidi(tuning, bassStr, bf), pitchClass: bassPc },
              { stringIndex: midStr, fret: mf, midi: mMidi, pitchClass: mPc },
              { stringIndex: topStr, fret: tf, midi: tMidi, pitchClass: remainingPc },
            ];
            const key = positions.map((p) => `${p.stringIndex}:${p.fret}`).join('|');
            if (seen.has(key)) continue;
            seen.add(key);

            results.push({
              id: `triad-${chordDef.id}-${ordered.join('')}-inv${inv}-${bf}-${mf}-${tf}`,
              chordId: chordDef.id,
              rootPc,
              inversion: inv,
              inversionLabel: INVERSION_LABELS[inv],
              stringGroupLabel: stringGroupLabel(ordered),
              positions,
              ...spanInfo,
            });
          }
        }
      }
    }
  }

  return results.sort(
    (a, b) => a.minFret - b.minFret || a.maxFret - b.maxFret || a.inversion - b.inversion,
  );
}

/**
 * 动态搜索七和弦 4 弦封闭/跳弦把位（非空弦跨度 <= 4 品，完整包含 4 个和弦组成音）。
 */
export function generateSeventhVoicings(
  tuning: TuningPreset,
  rootPc: PitchClass,
  chordDef: ChordDefinition,
  maxFret = 18,
): ChordVoicing[] {
  if (chordDef.isTriad) return [];
  const targetPcs = getChordPitchClasses(rootPc, chordDef);
  const results: ChordVoicing[] = [];
  const seen = new Set<string>();

  for (const group of SEVENTH_STRING_GROUPS) {
    const ordered = [...group].sort((a, b) => b - a);
    const [s0, s1, s2, s3] = ordered;

    const mapFrets = (s: StringIndex): { fret: number; midi: number; pc: PitchClass }[] => {
      const list: { fret: number; midi: number; pc: PitchClass }[] = [];
      for (let f = 0; f <= maxFret; f++) {
        const midi = getFretMidi(tuning, s, f);
        const pc = mod12(midi);
        if (targetPcs.includes(pc)) {
          list.push({ fret: f, midi, pc });
        }
      }
      return list;
    };

    const l0 = mapFrets(s0);
    const l1 = mapFrets(s1);
    const l2 = mapFrets(s2);
    const l3 = mapFrets(s3);

    // 首版聚焦根音低音和弦把位，避免组合爆炸同时贴合实用爵士/流行握法
    for (const p0 of l0) {
      if (p0.pc !== rootPc) continue;
      for (const p1 of l1) {
        if (p1.pc === p0.pc || Math.abs(p1.fret - p0.fret) > 4) continue;
        for (const p2 of l2) {
          if (p2.pc === p0.pc || p2.pc === p1.pc || Math.abs(p2.fret - p0.fret) > 4) continue;
          for (const p3 of l3) {
            if (p3.pc === p0.pc || p3.pc === p1.pc || p3.pc === p2.pc) continue;
            const spanInfo = computeSpan([p0.fret, p1.fret, p2.fret, p3.fret]);
            if (spanInfo.frettedSpan > 4) continue;

            const positions: FretPosition[] = [
              { stringIndex: s0, fret: p0.fret, midi: p0.midi, pitchClass: p0.pc },
              { stringIndex: s1, fret: p1.fret, midi: p1.midi, pitchClass: p1.pc },
              { stringIndex: s2, fret: p2.fret, midi: p2.midi, pitchClass: p2.pc },
              { stringIndex: s3, fret: p3.fret, midi: p3.midi, pitchClass: p3.pc },
            ];
            const key = positions.map((p) => `${p.stringIndex}:${p.fret}`).join('|');
            if (seen.has(key)) continue;
            seen.add(key);

            results.push({
              id: `7th-${chordDef.id}-${ordered.join('')}-${p0.fret}-${p1.fret}-${p2.fret}-${p3.fret}`,
              chordId: chordDef.id,
              rootPc,
              inversion: 0,
              inversionLabel: '原位',
              stringGroupLabel: stringGroupLabel(ordered),
              positions,
              ...spanInfo,
            });
          }
        }
      }
    }
  }

  return results.sort((a, b) => a.minFret - b.minFret || a.frettedSpan - b.frettedSpan);
}

export interface ChordVoicingOptions {
  includeOpenShapes?: boolean;
  includeCagedShapes?: boolean;
  onlyRootPosition?: boolean;
  voicingStyle?: 'all' | 'open' | 'movable' | 'caged';
  cagedShapes?: readonly CagedShapeName[];
  cagedPracticalOnly?: boolean;
}

/** 统一输出国际记号与中文双语和弦名称（如 "Bdim · B 减三和弦"） */
export function formatChordDisplayName(rootLabel: string, chordDef: ChordDefinition): string {
  return `${rootLabel}${chordDef.symbol} · ${rootLabel} ${chordDef.name}`;
}

/**
 * 动态生成强力和弦（根音 + 纯五度 / 可选高八度根音）原位把位。
 */
export function generatePowerChordVoicings(
  tuning: TuningPreset,
  rootPc: PitchClass,
  chordDef: ChordDefinition,
  maxFret = 18,
): ChordVoicing[] {
  const fifthPc = mod12(rootPc + 7);
  const results: ChordVoicing[] = [];
  const seen = new Set<string>();

  for (const [bassStr, fifthStr] of POWER_STRING_GROUPS) {
    for (let bf = 0; bf <= maxFret; bf++) {
      const bMidi = getFretMidi(tuning, bassStr, bf);
      if (mod12(bMidi) !== rootPc) continue;

      const fMidi = bMidi + 7;
      const ff = fMidi - tuning.stringsMidi[fifthStr];
      if (ff < 0 || ff > maxFret) continue;
      if (mod12(fMidi) !== fifthPc) continue;

      const spanInfo = computeSpan([bf, ff]);
      if (spanInfo.frettedSpan > 3) continue;

      const positions: FretPosition[] = [
        { stringIndex: bassStr, fret: bf, midi: bMidi, pitchClass: rootPc },
        { stringIndex: fifthStr, fret: ff, midi: fMidi, pitchClass: fifthPc },
      ];
      const key = positions.map((p) => `${p.stringIndex}:${p.fret}`).join('|');
      if (seen.has(key)) continue;
      seen.add(key);

      results.push({
        id: `pow2-${chordDef.id}-${bassStr}${fifthStr}-${bf}-${ff}`,
        chordId: chordDef.id,
        rootPc,
        inversion: 0,
        inversionLabel: '原位',
        stringGroupLabel: stringGroupLabel([bassStr, fifthStr]),
        positions,
        ...spanInfo,
      });
    }
  }

  for (const [bassStr, fifthStr, octStr] of POWER_OCTAVE_STRING_GROUPS) {
    for (let bf = 0; bf <= maxFret; bf++) {
      const bMidi = getFretMidi(tuning, bassStr, bf);
      if (mod12(bMidi) !== rootPc) continue;

      const fMidi = bMidi + 7;
      const ff = fMidi - tuning.stringsMidi[fifthStr];
      const oMidi = bMidi + 12;
      const of = oMidi - tuning.stringsMidi[octStr];
      if (ff < 0 || ff > maxFret || of < 0 || of > maxFret) continue;

      const spanInfo = computeSpan([bf, ff, of]);
      if (spanInfo.frettedSpan > 3) continue;

      const positions: FretPosition[] = [
        { stringIndex: bassStr, fret: bf, midi: bMidi, pitchClass: rootPc },
        { stringIndex: fifthStr, fret: ff, midi: fMidi, pitchClass: fifthPc },
        { stringIndex: octStr, fret: of, midi: oMidi, pitchClass: rootPc },
      ];
      const key = positions.map((p) => `${p.stringIndex}:${p.fret}`).join('|');
      if (seen.has(key)) continue;
      seen.add(key);

      results.push({
        id: `pow3-${chordDef.id}-${bassStr}${fifthStr}${octStr}-${bf}-${ff}-${of}`,
        chordId: chordDef.id,
        rootPc,
        inversion: 0,
        inversionLabel: '原位(含八度)',
        stringGroupLabel: stringGroupLabel([bassStr, fifthStr, octStr]),
        positions,
        ...spanInfo,
      });
    }
  }

  return results.sort((a, b) => a.minFret - b.minFret || a.positions.length - b.positions.length);
}

/** 统一和弦把位生成器（强力 / 三和弦 / 七和弦 + 标准调弦开放指法） */
export function generateChordVoicings(
  tuning: TuningPreset,
  rootPc: PitchClass,
  chordDef: ChordDefinition,
  maxFret = 18,
  options?: ChordVoicingOptions,
): ChordVoicing[] {
  const style = options?.voicingStyle ?? 'all';
  const includeOpen = style !== 'movable' && options?.includeOpenShapes !== false;

  const rawMovable =
    chordDef.voicingType === 'power'
      ? generatePowerChordVoicings(tuning, rootPc, chordDef, maxFret)
      : chordDef.voicingType === 'triad'
        ? generateTriadVoicings(tuning, rootPc, chordDef, maxFret)
        : generateSeventhVoicings(tuning, rootPc, chordDef, maxFret);

  const movableList = options?.onlyRootPosition
    ? rawMovable.filter((v) => v.inversion === 0)
    : rawMovable;

  const openList = includeOpen ? getOpenChordVoicings(tuning, rootPc, chordDef, maxFret) : [];
  const cagedList =
    options?.includeCagedShapes && style !== 'open'
      ? generateCagedChordVoicings(tuning, rootPc, chordDef, maxFret)
      : [];

  if (style === 'open') {
    return openList.length > 0 ? openList : movableList;
  }

  if (style === 'movable') {
    return movableList;
  }

  if (style === 'caged') {
    const allowedSet =
      options?.cagedShapes && options.cagedShapes.length > 0
        ? new Set(options.cagedShapes)
        : null;
    const cagedOpenList = openList.filter(
      (v) => v.cagedShape != null && (!allowedSet || allowedSet.has(v.cagedShape)),
    );
    const cagedGenerated = generateCagedChordVoicings(tuning, rootPc, chordDef, maxFret, {
      allowedShapes: options?.cagedShapes,
      practicalOnly: options?.cagedPracticalOnly,
    });
    const mergedCaged: ChordVoicing[] = [];
    const seenCaged = new Set<string>();
    for (const v of [...cagedOpenList, ...cagedGenerated]) {
      const sig = [...v.positions]
        .sort((a, b) => b.stringIndex - a.stringIndex)
        .map((p) => `${p.stringIndex}:${p.fret}`)
        .join('|');
      if (seenCaged.has(sig)) continue;
      seenCaged.add(sig);
      mergedCaged.push(v);
    }
    if (mergedCaged.length > 0) {
      return mergedCaged.sort(
        (a, b) => a.minFret - b.minFret || (b.isOpenShape ? 1 : 0) - (a.isOpenShape ? 1 : 0),
      );
    }
    return movableList;
  }

  // 按琴格签名去重合并，优先级：开放指法 > CAGED 全指型 > 动态三/四弦把位
  const merged: ChordVoicing[] = [];
  const seen = new Set<string>();
  for (const v of [...openList, ...cagedList, ...movableList]) {
    const sig = [...v.positions]
      .sort((a, b) => b.stringIndex - a.stringIndex)
      .map((p) => `${p.stringIndex}:${p.fret}`)
      .join('|');
    if (seen.has(sig)) continue;
    seen.add(sig);
    merged.push(v);
  }
  return merged;
}

export interface WindowVoicingResult {
  voicings: ChordVoicing[];
  matchedInWindow: boolean;
}

/**
 * 按指定品位窗口（如 CAGED 把位或 3NPS 指型）筛选并排序和弦把位：
 * 1. 若指定 preferredCagedShape，优先置顶与该把位重叠的同名 CAGED 全指型；
 * 2. 否则优先返回严格落在 [wMin, wMax] 内的把位（兼顾开放指法、原位与窗口中心距）；
 * 3. 若严格匹配为空，放宽至允许 ±1 品边缘延伸且与窗口重叠的把位；
 * 4. 极端情况仍为空时按窗口中心距离排序返回全部把位并标记 matchedInWindow: false。
 */
export function filterVoicingsForWindow(
  voicings: ChordVoicing[],
  window: [number, number] | null,
  preferredCagedShape?: CagedShapeName,
): WindowVoicingResult {
  if (!window || voicings.length === 0) {
    return { voicings, matchedInWindow: voicings.length > 0 };
  }

  const [wMin, wMax] = window;
  const center = (wMin + wMax) / 2;
  const dist = (v: ChordVoicing) => Math.abs((v.minFret + v.maxFret) / 2 - center);
  const shapeRank = (v: ChordVoicing) =>
    preferredCagedShape && v.cagedShape === preferredCagedShape ? 1 : 0;

  if (preferredCagedShape) {
    const preferredOverlapping = voicings.filter(
      (v) =>
        v.cagedShape === preferredCagedShape &&
        v.maxFret >= wMin &&
        v.minFret <= wMax &&
        v.minFret >= Math.max(0, wMin - 1) &&
        v.maxFret <= wMax + 2,
    );
    if (preferredOverlapping.length > 0) {
      const restStrict = voicings.filter(
        (v) => !preferredOverlapping.includes(v) && v.minFret >= wMin && v.maxFret <= wMax,
      );
      preferredOverlapping.sort(
        (a, b) => (b.isOpenShape ? 1 : 0) - (a.isOpenShape ? 1 : 0) || dist(a) - dist(b),
      );
      restStrict.sort(
        (a, b) => a.inversion - b.inversion || dist(a) - dist(b) || a.minFret - b.minFret,
      );
      return { voicings: [...preferredOverlapping, ...restStrict], matchedInWindow: true };
    }
  }

  const strict = voicings.filter((v) => v.minFret >= wMin && v.maxFret <= wMax);
  if (strict.length > 0) {
    strict.sort(
      (a, b) =>
        shapeRank(b) - shapeRank(a) ||
        (b.isOpenShape ? 1 : 0) - (a.isOpenShape ? 1 : 0) ||
        a.inversion - b.inversion ||
        dist(a) - dist(b) ||
        a.minFret - b.minFret,
    );
    return { voicings: strict, matchedInWindow: true };
  }

  const relaxedMin = Math.max(0, wMin - 1);
  const relaxedMax = wMax + 1;
  const relaxed = voicings.filter(
    (v) =>
      v.maxFret >= wMin &&
      v.minFret <= wMax &&
      v.minFret >= relaxedMin &&
      v.maxFret <= relaxedMax,
  );
  if (relaxed.length > 0) {
    relaxed.sort(
      (a, b) => shapeRank(b) - shapeRank(a) || dist(a) - dist(b) || a.inversion - b.inversion,
    );
    return { voicings: relaxed, matchedInWindow: true };
  }

  const fallback = [...voicings].sort(
    (a, b) => shapeRank(b) - shapeRank(a) || dist(a) - dist(b),
  );
  return { voicings: fallback, matchedInWindow: false };
}
