import type {
  CagedPlayability,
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

const STANDARD_TUNING_MIDI: readonly number[] = [64, 59, 55, 50, 45, 40];

export interface OpenChordTemplate {
  id: string;
  label: string;
  rootPc: PitchClass;
  chordId: ChordId;
  cagedShape?: CagedShapeName;
  /** 按 6 弦（低音）到 1 弦（高音）排列的品位；null 表示静音弦 (x) */
  frets6To1: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ];
  fingerHint: string;
}

/**
 * 标准调弦（E-A-D-G-B-E）0–3 品经典开放和弦指法模板库。
 * 每条模板均确保包含和弦全部组成音且低音弦为根音。
 */
export const OPEN_CHORD_TEMPLATES: readonly OpenChordTemplate[] = [
  // 大三和弦 (maj)
  {
    id: 'open-C-maj',
    label: 'C',
    rootPc: 0,
    chordId: 'maj',
    cagedShape: 'C',
    frets6To1: [null, 3, 2, 0, 1, 0],
    fingerHint: '食指 2弦1品 · 中指 4弦2品 · 无名指 5弦3品',
  },
  {
    id: 'open-G-maj',
    label: 'G',
    rootPc: 7,
    chordId: 'maj',
    cagedShape: 'G',
    frets6To1: [3, 2, 0, 0, 0, 3],
    fingerHint: '中指 6弦3品 · 食指 5弦2品 · 无名指/小指 1弦3品',
  },
  {
    id: 'open-D-maj',
    label: 'D',
    rootPc: 2,
    chordId: 'maj',
    cagedShape: 'D',
    frets6To1: [null, null, 0, 2, 3, 2],
    fingerHint: '食指 3弦2品 · 中指 1弦2品 · 无名指 2弦3品',
  },
  {
    id: 'open-A-maj',
    label: 'A',
    rootPc: 9,
    chordId: 'maj',
    cagedShape: 'A',
    frets6To1: [null, 0, 2, 2, 2, 0],
    fingerHint: '食/中/无名指依次按 4/3/2 弦 2 品',
  },
  {
    id: 'open-E-maj',
    label: 'E',
    rootPc: 4,
    chordId: 'maj',
    cagedShape: 'E',
    frets6To1: [0, 2, 2, 1, 0, 0],
    fingerHint: '食指 3弦1品 · 中指 5弦2品 · 无名指 4弦2品',
  },
  {
    id: 'open-F-maj-mini',
    label: 'F',
    rootPc: 5,
    chordId: 'maj',
    frets6To1: [null, null, 3, 2, 1, 1],
    fingerHint: '小横按入门版：食指小横按 1/2 弦 1 品 · 中指 3弦2品 · 无名指 4弦3品',
  },

  // 小三和弦 (min)
  {
    id: 'open-A-min',
    label: 'Am',
    rootPc: 9,
    chordId: 'min',
    cagedShape: 'A',
    frets6To1: [null, 0, 2, 2, 1, 0],
    fingerHint: '食指 2弦1品 · 中指 4弦2品 · 无名指 3弦2品',
  },
  {
    id: 'open-E-min',
    label: 'Em',
    rootPc: 4,
    chordId: 'min',
    cagedShape: 'E',
    frets6To1: [0, 2, 2, 0, 0, 0],
    fingerHint: '中指 5弦2品 · 无名指 4弦2品',
  },
  {
    id: 'open-D-min',
    label: 'Dm',
    rootPc: 2,
    chordId: 'min',
    cagedShape: 'D',
    frets6To1: [null, null, 0, 2, 3, 1],
    fingerHint: '食指 1弦1品 · 中指 3弦2品 · 无名指 2弦3品',
  },

  // 挂留与加九色彩和弦 (sus2 / sus4 / add9)
  {
    id: 'open-C-add9',
    label: 'Cadd9',
    rootPc: 0,
    chordId: 'add9',
    frets6To1: [null, 3, 2, 0, 3, 0],
    fingerHint: '中指 5弦3品 · 食指 4弦2品 · 无名指 2弦3品',
  },
  {
    id: 'open-D-sus2',
    label: 'Dsus2',
    rootPc: 2,
    chordId: 'sus2',
    frets6To1: [null, null, 0, 2, 3, 0],
    fingerHint: '食指 3弦2品 · 无名指 2弦3品（1 弦空弦 E 为 2 度音）',
  },
  {
    id: 'open-D-sus4',
    label: 'Dsus4',
    rootPc: 2,
    chordId: 'sus4',
    frets6To1: [null, null, 0, 2, 3, 3],
    fingerHint: '在 D 和弦基础上，小指按 1弦3品（G 为 4 度音）',
  },
  {
    id: 'open-A-sus2',
    label: 'Asus2',
    rootPc: 9,
    chordId: 'sus2',
    frets6To1: [null, 0, 2, 2, 0, 0],
    fingerHint: '中指 4弦2品 · 无名指 3弦2品（2 弦空弦 B 为 2 度音）',
  },
  {
    id: 'open-A-sus4',
    label: 'Asus4',
    rootPc: 9,
    chordId: 'sus4',
    frets6To1: [null, 0, 2, 2, 3, 0],
    fingerHint: '在 A 和弦基础上，小指按 2弦3品（D 为 4 度音）',
  },
  {
    id: 'open-E-sus4',
    label: 'Esus4',
    rootPc: 4,
    chordId: 'sus4',
    frets6To1: [0, 2, 2, 2, 0, 0],
    fingerHint: '在 E 和弦基础上，小指按 3弦2品（A 为 4 度音）',
  },

  // 开放七和弦 (7 / m7 / maj7)
  {
    id: 'open-G-7',
    label: 'G7',
    rootPc: 7,
    chordId: '7',
    cagedShape: 'G',
    frets6To1: [3, 2, 0, 0, 0, 1],
    fingerHint: '无名指 6弦3品 · 中指 5弦2品 · 食指 1弦1品',
  },
  {
    id: 'open-D-7',
    label: 'D7',
    rootPc: 2,
    chordId: '7',
    cagedShape: 'D',
    frets6To1: [null, null, 0, 2, 1, 2],
    fingerHint: '食指 2弦1品 · 中指 3弦2品 · 无名指 1弦2品',
  },
  {
    id: 'open-A-7',
    label: 'A7',
    rootPc: 9,
    chordId: '7',
    cagedShape: 'A',
    frets6To1: [null, 0, 2, 0, 2, 0],
    fingerHint: '中指 4弦2品 · 无名指 2弦2品（3 弦空弦 G 为 b7 音）',
  },
  {
    id: 'open-E-7',
    label: 'E7',
    rootPc: 4,
    chordId: '7',
    cagedShape: 'E',
    frets6To1: [0, 2, 0, 1, 0, 0],
    fingerHint: '中指 5弦2品 · 食指 3弦1品（4 弦空弦 D 为 b7 音）',
  },
  {
    id: 'open-A-m7',
    label: 'Am7',
    rootPc: 9,
    chordId: 'm7',
    cagedShape: 'A',
    frets6To1: [null, 0, 2, 0, 1, 0],
    fingerHint: '中指 4弦2品 · 食指 2弦1品（3 弦空弦 G 为 b7 音）',
  },
  {
    id: 'open-E-m7',
    label: 'Em7',
    rootPc: 4,
    chordId: 'm7',
    cagedShape: 'E',
    frets6To1: [0, 2, 2, 0, 3, 0],
    fingerHint: '食指 5弦2品 · 中指 4弦2品 · 无名指 2弦3品',
  },
  {
    id: 'open-D-m7',
    label: 'Dm7',
    rootPc: 2,
    chordId: 'm7',
    cagedShape: 'D',
    frets6To1: [null, null, 0, 2, 1, 1],
    fingerHint: '食指小横按 1/2 弦 1 品 · 中指 3弦2品',
  },
  {
    id: 'open-C-maj7',
    label: 'Cmaj7',
    rootPc: 0,
    chordId: 'maj7',
    cagedShape: 'C',
    frets6To1: [null, 3, 2, 0, 0, 0],
    fingerHint: '无名指 5弦3品 · 中指 4弦2品（2 弦空弦 B 为大七度音）',
  },
  {
    id: 'open-F-maj7',
    label: 'Fmaj7',
    rootPc: 5,
    chordId: 'maj7',
    frets6To1: [null, null, 3, 2, 1, 0],
    fingerHint: '无名指 4弦3品 · 中指 3弦2品 · 食指 2弦1品 · 1 弦空弦 E',
  },
  {
    id: 'open-A-maj7',
    label: 'Amaj7',
    rootPc: 9,
    chordId: 'maj7',
    cagedShape: 'A',
    frets6To1: [null, 0, 2, 1, 2, 0],
    fingerHint: '中指 4弦2品 · 食指 3弦1品 · 无名指 2弦2品',
  },
  {
    id: 'open-D-maj7',
    label: 'Dmaj7',
    rootPc: 2,
    chordId: 'maj7',
    cagedShape: 'D',
    frets6To1: [null, null, 0, 2, 2, 2],
    fingerHint: '食指小横按 1/2/3 弦 2 品（4 弦空弦 D 为根音）',
  },
];

/** 判断当前调弦是否严格为标准调弦 E-A-D-G-B-E */
export function isStandardTuning(tuning: TuningPreset): boolean {
  if (tuning.id !== 'standard') return false;
  if (tuning.stringsMidi.length !== 6) return false;
  return STANDARD_TUNING_MIDI.every((m, idx) => tuning.stringsMidi[idx] === m);
}

/**
 * 获取标准调弦下的开放和弦指法。
 * 若当前非标准调弦，返回空数组以自动回落至动态算法。
 */
export function getOpenChordVoicings(
  tuning: TuningPreset,
  rootPc: PitchClass,
  chordDef: ChordDefinition,
  maxFret = 18,
): ChordVoicing[] {
  if (!isStandardTuning(tuning)) return [];

  const matches = OPEN_CHORD_TEMPLATES.filter(
    (t) => t.rootPc === rootPc && t.chordId === chordDef.id,
  );
  const voicings: ChordVoicing[] = [];

  for (const tpl of matches) {
    const positions: FretPosition[] = [];
    const mutedStrings: StringIndex[] = [];
    let exceedsMaxFret = false;

    for (let i = 0; i < 6; i++) {
      const stringIndex = (5 - i) as StringIndex;
      const fret = tpl.frets6To1[i];
      if (fret === null) {
        mutedStrings.push(stringIndex);
        continue;
      }
      if (fret > maxFret) {
        exceedsMaxFret = true;
        break;
      }
      const midi = getFretMidi(tuning, stringIndex, fret);
      positions.push({
        stringIndex,
        fret,
        midi,
        pitchClass: mod12(midi),
      });
    }

    if (exceedsMaxFret || positions.length === 0) continue;

    const frets = positions.map((p) => p.fret);
    const minFret = Math.min(...frets);
    const maxPosFret = Math.max(...frets);
    const fretted = frets.filter((f) => f > 0);
    const frettedSpan = fretted.length > 0 ? Math.max(...fretted) - Math.min(...fretted) : 0;
    const rootStringIndex = Math.max(...positions.map((p) => p.stringIndex)) as StringIndex;

    voicings.push({
      id: tpl.id,
      chordId: chordDef.id,
      rootPc,
      inversion: 0,
      inversionLabel: '开放指法',
      stringGroupLabel: tpl.cagedShape ? `${tpl.cagedShape}型 · 开放把位` : '开放把位',
      positions,
      minFret,
      maxFret: maxPosFret,
      frettedSpan,
      isOpenShape: true,
      mutedStrings,
      fingerHint: tpl.fingerHint,
      cagedShape: tpl.cagedShape,
      playability: 'open',
      rootStringIndex,
    });
  }

  return voicings;
}

export interface CagedChordShapeTemplate {
  shape: CagedShapeName;
  chordId: ChordId;
  /** 该指型在 0 品（开放）时的根音音级 */
  openRootPc: PitchClass;
  /** 按 6 弦（低音）到 1 弦（高音）排列的相对品位偏移；null 表示静音弦 */
  offsets6To1: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ];
  /** 高把位平移时的实用度分级：A/E/D 为实用顺手，完整 6 弦 C/G 为高难度跨度 */
  movablePlayability: 'practical' | 'stretch';
  /** 仅用于高把位平移（shift > 0）的精简把位，开放把位仍保留完整模板 */
  movableOnly?: boolean;
  /** 是否为 4 弦精简实用片段 */
  isFragment?: boolean;
}

export interface CagedChordVoicingOptions {
  allowedShapes?: readonly CagedShapeName[];
  practicalOnly?: boolean;
}

/**
 * 标准调弦 CAGED 五指型全和弦平移模板（支持大三 / 小三 / 属七 / 大七 / 小七）。
 */
export const CAGED_CHORD_SHAPES: readonly CagedChordShapeTemplate[] = [
  // 大三和弦 (maj)
  { shape: 'C', chordId: 'maj', openRootPc: 0, offsets6To1: [null, 3, 2, 0, 1, 0], movablePlayability: 'stretch' },
  { shape: 'A', chordId: 'maj', openRootPc: 9, offsets6To1: [null, 0, 2, 2, 2, 0], movablePlayability: 'practical' },
  { shape: 'G', chordId: 'maj', openRootPc: 7, offsets6To1: [3, 2, 0, 0, 0, 3], movablePlayability: 'stretch' },
  { shape: 'E', chordId: 'maj', openRootPc: 4, offsets6To1: [0, 2, 2, 1, 0, 0], movablePlayability: 'practical' },
  { shape: 'D', chordId: 'maj', openRootPc: 2, offsets6To1: [null, null, 0, 2, 3, 2], movablePlayability: 'practical' },

  // 小三和弦 (min)
  { shape: 'C', chordId: 'min', openRootPc: 0, offsets6To1: [null, 3, 1, 0, 1, null], movablePlayability: 'stretch' },
  { shape: 'A', chordId: 'min', openRootPc: 9, offsets6To1: [null, 0, 2, 2, 1, 0], movablePlayability: 'practical' },
  { shape: 'G', chordId: 'min', openRootPc: 7, offsets6To1: [3, 1, 0, 0, 3, null], movablePlayability: 'stretch' },
  { shape: 'E', chordId: 'min', openRootPc: 4, offsets6To1: [0, 2, 2, 0, 0, 0], movablePlayability: 'practical' },
  { shape: 'D', chordId: 'min', openRootPc: 2, offsets6To1: [null, null, 0, 2, 3, 1], movablePlayability: 'practical' },

  // 属七和弦 (7)
  { shape: 'C', chordId: '7', openRootPc: 0, offsets6To1: [null, 3, 2, 3, 1, 3], movablePlayability: 'stretch' },
  { shape: 'A', chordId: '7', openRootPc: 9, offsets6To1: [null, 0, 2, 0, 2, 0], movablePlayability: 'practical' },
  { shape: 'G', chordId: '7', openRootPc: 7, offsets6To1: [3, 2, 0, 0, 0, 1], movablePlayability: 'stretch' },
  { shape: 'E', chordId: '7', openRootPc: 4, offsets6To1: [0, 2, 0, 1, 0, 0], movablePlayability: 'practical' },
  { shape: 'D', chordId: '7', openRootPc: 2, offsets6To1: [null, null, 0, 2, 1, 2], movablePlayability: 'practical' },

  // 大七和弦 (maj7)
  { shape: 'C', chordId: 'maj7', openRootPc: 0, offsets6To1: [null, 3, 2, 0, 0, 0], movablePlayability: 'stretch' },
  { shape: 'A', chordId: 'maj7', openRootPc: 9, offsets6To1: [null, 0, 2, 1, 2, 0], movablePlayability: 'practical' },
  { shape: 'E', chordId: 'maj7', openRootPc: 4, offsets6To1: [0, null, 1, 1, 0, null], movablePlayability: 'practical' },
  { shape: 'D', chordId: 'maj7', openRootPc: 2, offsets6To1: [null, null, 0, 2, 2, 2], movablePlayability: 'practical' },

  // 小七和弦 (m7)
  { shape: 'A', chordId: 'm7', openRootPc: 9, offsets6To1: [null, 0, 2, 0, 1, 0], movablePlayability: 'practical' },
  { shape: 'E', chordId: 'm7', openRootPc: 4, offsets6To1: [0, 2, 0, 0, 0, 0], movablePlayability: 'practical' },
  { shape: 'D', chordId: 'm7', openRootPc: 2, offsets6To1: [null, null, 0, 2, 1, 1], movablePlayability: 'practical' },

  // 高把位 4 弦实用精简片段（仅 shift > 0 且 practicalOnly 开启时启用）
  {
    shape: 'C',
    chordId: 'maj',
    openRootPc: 0,
    offsets6To1: [null, 3, 2, 0, 1, null],
    movablePlayability: 'practical',
    movableOnly: true,
    isFragment: true,
  },
  {
    shape: 'G',
    chordId: 'maj',
    openRootPc: 7,
    offsets6To1: [3, 2, 0, 0, null, null],
    movablePlayability: 'practical',
    movableOnly: true,
    isFragment: true,
  },
  {
    shape: 'G',
    chordId: 'min',
    openRootPc: 7,
    offsets6To1: [3, 1, 0, 0, null, null],
    movablePlayability: 'practical',
    movableOnly: true,
    isFragment: true,
  },
  {
    shape: 'C',
    chordId: 'maj7',
    openRootPc: 0,
    offsets6To1: [null, 3, 2, 0, 0, null],
    movablePlayability: 'practical',
    movableOnly: true,
    isFragment: true,
  },
];

/**
 * 动态生成任意根音在标准调弦下的 CAGED 五指型全和弦把位（包含开放把位与高把位平移）。
 */
export function generateCagedChordVoicings(
  tuning: TuningPreset,
  rootPc: PitchClass,
  chordDef: ChordDefinition,
  maxFret = 18,
  options?: CagedChordVoicingOptions,
): ChordVoicing[] {
  if (!isStandardTuning(tuning)) return [];

  const allowedSet =
    options?.allowedShapes && options.allowedShapes.length > 0
      ? new Set(options.allowedShapes)
      : null;
  const practicalOnly = Boolean(options?.practicalOnly);

  const matches = CAGED_CHORD_SHAPES.filter(
    (t) => t.chordId === chordDef.id && (!allowedSet || allowedSet.has(t.shape)),
  );
  const results: ChordVoicing[] = [];

  for (const tpl of matches) {
    const baseShift = mod12(rootPc - tpl.openRootPc);
    for (const shift of [baseShift, baseShift + 12]) {
      const isOpen = shift === 0;
      if (isOpen) {
        if (tpl.movableOnly) continue;
        // 若已有同名开放和弦模板则避免重复
        if (
          OPEN_CHORD_TEMPLATES.some(
            (o) => o.chordId === chordDef.id && o.rootPc === rootPc && o.cagedShape === tpl.shape,
          )
        ) {
          continue;
        }
      } else {
        if (practicalOnly) {
          if (tpl.movablePlayability === 'stretch') continue;
        } else if (tpl.movableOnly) {
          continue;
        }
      }

      const positions: FretPosition[] = [];
      const mutedStrings: StringIndex[] = [];
      let outOfRange = false;

      for (let i = 0; i < 6; i++) {
        const stringIndex = (5 - i) as StringIndex;
        const offset = tpl.offsets6To1[i];
        if (offset === null) {
          mutedStrings.push(stringIndex);
          continue;
        }
        const fret = offset + shift;
        if (fret > maxFret) {
          outOfRange = true;
          break;
        }
        const midi = getFretMidi(tuning, stringIndex, fret);
        positions.push({
          stringIndex,
          fret,
          midi,
          pitchClass: mod12(midi),
        });
      }

      if (outOfRange || positions.length === 0) continue;

      const frets = positions.map((p) => p.fret);
      const minFret = Math.min(...frets);
      const maxPosFret = Math.max(...frets);
      const fretted = frets.filter((f) => f > 0);
      const frettedSpan = fretted.length > 0 ? Math.max(...fretted) - Math.min(...fretted) : 0;
      const rootStringIndex = Math.max(...positions.map((p) => p.stringIndex)) as StringIndex;
      const playability: CagedPlayability = isOpen ? 'open' : tpl.movablePlayability;

      results.push({
        id: tpl.isFragment
          ? `caged-${tpl.shape}-${chordDef.id}-frag-pc${rootPc}-s${shift}`
          : `caged-${tpl.shape}-${chordDef.id}-pc${rootPc}-s${shift}`,
        chordId: chordDef.id,
        rootPc,
        inversion: 0,
        inversionLabel: isOpen
          ? '开放指法'
          : tpl.isFragment
            ? 'CAGED 4弦实用把位'
            : 'CAGED 全指型',
        stringGroupLabel: isOpen
          ? `${tpl.shape}型 · 开放把位`
          : tpl.isFragment
            ? `${tpl.shape}型 · 4弦实用把位`
            : `${tpl.shape}型把位`,
        positions,
        minFret,
        maxFret: maxPosFret,
        frettedSpan,
        isOpenShape: isOpen,
        mutedStrings,
        cagedShape: tpl.shape,
        playability,
        rootStringIndex,
        fingerHint: isOpen
          ? undefined
          : tpl.isFragment
            ? `${tpl.shape}型 4 弦精简把位（避开高把位大跨度横按，以 ${shift} 品为定位基准）`
            : `${tpl.shape}型平移把位（以 ${shift} 品为基准横按 / 定位）`,
      });
    }
  }

  return results;
}
