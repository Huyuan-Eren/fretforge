import { getChordById } from './chords';
import { NATURAL_SEMITONES, mod12, spellChordNotes, spellNoteForLetter } from './notes';
import { getScaleById } from './scales';
import type {
  ChordId,
  DiatonicChordEntry,
  DiatonicChordMode,
  DiatonicScaleContext,
  HarmonicFunction,
  ProgressionPreset,
  RootSpec,
  ScaleDefinition,
  ScaleId,
} from './types';

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;

const FUNCTION_LABELS: Record<HarmonicFunction, string> = {
  T: '主功能',
  SD: '下属功能',
  D: '属功能',
};

const CHORD_QUALITY_CN: Partial<Record<ChordId, string>> = {
  maj: '大三和弦',
  min: '小三和弦',
  dim: '减三和弦',
  aug: '增三和弦',
  maj7: '大七和弦',
  m7: '小七和弦',
  '7': '属七和弦',
  m7b5: '半减七和弦',
  dim7: '减七和弦',
  mMaj7: '小大七和弦',
  'maj7#5': '增大七和弦',
};

/**
 * 解析音阶对应的顺阶和弦推演母调：
 * - 7 声音阶直接使用自身；
 * - 五声音阶与小调布鲁斯映射至对应自然大/小调，并返回说明提示。
 */
export function resolveDiatonicSourceScale(scaleDef: ScaleDefinition): {
  sourceScale: ScaleDefinition;
  isMappedFromParent: boolean;
  mappingNotice?: string;
} {
  if (scaleDef.intervals.length === 7) {
    return { sourceScale: scaleDef, isMappedFromParent: false };
  }
  if (scaleDef.id === 'major-pentatonic') {
    return {
      sourceScale: getScaleById('major'),
      isMappedFromParent: true,
      mappingNotice: '大调五声音阶仅含 5 个音，已自动按母调「自然大调」显示完整 7 级顺阶和弦',
    };
  }
  return {
    sourceScale: getScaleById('minor'),
    isMappedFromParent: true,
    mappingNotice: `${scaleDef.name}为非七声音阶，已自动按母调「自然小调」显示完整 7 级顺阶和弦`,
  };
}

/**
 * 依据当前主音与音阶字母步进严格构造级数专属 RootSpec，
 * 确保 B 大调 C#m / A#dim、F# 大调 E#dim 等异名同音完全准确。
 */
export function makeDiatonicRootSpec(
  keyRootSpec: RootSpec,
  semitoneOffset: number,
  letterStep: number,
): RootSpec {
  const pitchClass = mod12(keyRootSpec.pitchClass + semitoneOffset);
  const letterIndex = (keyRootSpec.letterIndex + letterStep) % 7;
  const label = spellNoteForLetter(letterIndex, pitchClass);

  let delta = pitchClass - NATURAL_SEMITONES[letterIndex];
  if (delta > 6) delta -= 12;
  if (delta < -6) delta += 12;
  const accidental = Math.max(-1, Math.min(1, delta)) as -1 | 0 | 1;
  const preferFlat = delta < 0 || (delta === 0 && keyRootSpec.preferFlat);

  return {
    id: label,
    pitchClass,
    letterIndex,
    accidental,
    label,
    preferFlat,
  };
}

function matchTriadChordId(thirdSemi: number, fifthSemi: number): ChordId {
  if (thirdSemi === 4 && fifthSemi === 7) return 'maj';
  if (thirdSemi === 3 && fifthSemi === 7) return 'min';
  if (thirdSemi === 3 && fifthSemi === 6) return 'dim';
  if (thirdSemi === 4 && fifthSemi === 8) return 'aug';
  return thirdSemi === 3 ? 'min' : 'maj';
}

function matchSeventhChordId(thirdSemi: number, fifthSemi: number, seventhSemi: number): ChordId {
  if (thirdSemi === 4 && fifthSemi === 7 && seventhSemi === 11) return 'maj7';
  if (thirdSemi === 3 && fifthSemi === 7 && seventhSemi === 10) return 'm7';
  if (thirdSemi === 4 && fifthSemi === 7 && seventhSemi === 10) return '7';
  if (thirdSemi === 3 && fifthSemi === 6 && seventhSemi === 10) return 'm7b5';
  if (thirdSemi === 3 && fifthSemi === 6 && seventhSemi === 9) return 'dim7';
  if (thirdSemi === 3 && fifthSemi === 7 && seventhSemi === 11) return 'mMaj7';
  if (thirdSemi === 4 && fifthSemi === 8 && seventhSemi === 11) return 'maj7#5';
  return thirdSemi === 3 ? 'm7' : 'maj7';
}

function extractAccidentalPrefix(scaleDegreeLabel: string): string {
  const match = scaleDegreeLabel.match(/^(b+|#+)/);
  return match ? match[1] : '';
}

function formatRomanNumeral(
  degreeIndex: number,
  scaleDegreeLabel: string,
  chordId: ChordId,
): string {
  const prefix = extractAccidentalPrefix(scaleDegreeLabel);
  const upper = ROMAN_UPPER[degreeIndex];
  const lower = upper.toLowerCase();

  switch (chordId) {
    case 'maj':
      return `${prefix}${upper}`;
    case 'min':
      return `${prefix}${lower}`;
    case 'dim':
      return `${prefix}${lower}°`;
    case 'aug':
      return `${prefix}${upper}+`;
    case 'maj7':
      return `${prefix}${upper}maj7`;
    case 'm7':
      return `${prefix}${lower}7`;
    case '7':
      return `${prefix}${upper}7`;
    case 'm7b5':
      return `${prefix}${lower}ø7`;
    case 'dim7':
      return `${prefix}${lower}°7`;
    case 'mMaj7':
      return `${prefix}${lower}(maj7)`;
    case 'maj7#5':
      return `${prefix}${upper}+maj7`;
    default:
      return `${prefix}${upper}`;
  }
}

function getHarmonicFunction(degreeIndex: number): HarmonicFunction {
  if (degreeIndex === 0 || degreeIndex === 2 || degreeIndex === 5) return 'T';
  if (degreeIndex === 1 || degreeIndex === 3) return 'SD';
  return 'D';
}

function isTensionRareChord(chordId: ChordId): boolean {
  return chordId === 'dim' || chordId === 'aug' || chordId === 'm7b5' || chordId === 'dim7';
}

function getBeginnerTag(degreeIndex: number, chordId: ChordId): string {
  if (isTensionRareChord(chordId)) return '张力 · 少用';
  switch (degreeIndex) {
    case 0:
      return '主 · 回家';
    case 1:
      return chordId === 'min' || chordId === 'm7' ? '小 · 温柔过渡' : '色彩推进';
    case 2:
      return chordId === 'min' || chordId === 'm7' ? '柔和过渡' : '明亮关系';
    case 3:
      return '下属 · 展开';
    case 4:
      return '属 · 拉回主音';
    case 5:
      return '抒情 · 关系调';
    case 6:
      return '摇滚推进';
    default:
      return '调内和弦';
  }
}

function buildDerivationText(
  keyRootSpec: RootSpec,
  sourceScale: ScaleDefinition,
  degreeIndex: number,
  rootSpec: RootSpec,
  chordId: ChordId,
  chordLabel: string,
  chordNotes: string[],
  thirdSemi: number,
  fifthSemi: number,
  mode: DiatonicChordMode,
): string {
  const stepNums =
    mode === 'seventh'
      ? [
          degreeIndex + 1,
          ((degreeIndex + 2) % 7) + 1,
          ((degreeIndex + 4) % 7) + 1,
          ((degreeIndex + 6) % 7) + 1,
        ]
      : [degreeIndex + 1, ((degreeIndex + 2) % 7) + 1, ((degreeIndex + 4) % 7) + 1];

  const thirdName = thirdSemi === 3 ? '小三度（3半音）' : '大三度（4半音）';
  const fifthName =
    fifthSemi === 6 ? '减五度（6半音）' : fifthSemi === 8 ? '增五度（8半音）' : '纯五度（7半音）';
  const qualityName = CHORD_QUALITY_CN[chordId] ?? '调内和弦';
  const contrastTail =
    sourceScale.id === 'major' && degreeIndex === 1 && (chordId === 'min' || chordId === 'm7')
      ? `（非大三 ${rootSpec.label}，否则含调外音）`
      : '';

  return `取 ${keyRootSpec.label} ${sourceScale.name} 第 ${stepNums.join('/')} 音 ${chordNotes.join('-')} 叠三度：${chordNotes[0]}→${chordNotes[1]} 为${thirdName}，${chordNotes[0]}→${chordNotes[2]} 为${fifthName}，因此 ${degreeIndex + 1} 级天然是 ${chordLabel} ${qualityName}${contrastTail}。`;
}

/**
 * 为任意调性与音阶推演完整 7 级顺阶和弦（三和弦或七和弦）。
 */
export function getDiatonicChords(
  keyRootSpec: RootSpec,
  scaleDef: ScaleDefinition,
  mode: DiatonicChordMode = 'triad',
): DiatonicScaleContext {
  const { sourceScale, isMappedFromParent, mappingNotice } = resolveDiatonicSourceScale(scaleDef);
  const { intervals, letterSteps, degreeLabels } = sourceScale;

  const isModalOrAltered = sourceScale.id !== 'major' && sourceScale.id !== 'minor';
  const charPcs = new Set<number>(
    isModalOrAltered
      ? sourceScale.characteristicIntervals.map((iv) => mod12(keyRootSpec.pitchClass + iv))
      : [],
  );

  const chords: DiatonicChordEntry[] = [];

  for (let d = 0; d < 7; d++) {
    const rootIv = intervals[d];
    const rootLetterStep = letterSteps[d];
    const thirdSemi = mod12(intervals[(d + 2) % 7] - rootIv);
    const fifthSemi = mod12(intervals[(d + 4) % 7] - rootIv);
    const seventhSemi = mod12(intervals[(d + 6) % 7] - rootIv);

    const chordId =
      mode === 'seventh'
        ? matchSeventhChordId(thirdSemi, fifthSemi, seventhSemi)
        : matchTriadChordId(thirdSemi, fifthSemi);

    const chordDef = getChordById(chordId);
    const rootSpec = makeDiatonicRootSpec(keyRootSpec, rootIv, rootLetterStep);
    const spelling = spellChordNotes(rootSpec, chordDef);
    const chordNotes = chordDef.intervals.map((iv) => {
      const pc = mod12(rootSpec.pitchClass + iv);
      return spelling.get(pc) ?? '';
    });

    const chordLabel = `${rootSpec.label}${chordDef.symbol}`;
    const roman = formatRomanNumeral(d, degreeLabels[d], chordId);
    const harmonicFunction = getHarmonicFunction(d);
    const isTensionRare = isTensionRareChord(chordId);

    const characteristicNoteNames: string[] = [];
    if (isModalOrAltered) {
      for (const iv of chordDef.intervals) {
        const pc = mod12(rootSpec.pitchClass + iv);
        if (charPcs.has(pc)) {
          const name = spelling.get(pc);
          if (name && !characteristicNoteNames.includes(name)) {
            characteristicNoteNames.push(name);
          }
        }
      }
    }

    chords.push({
      degreeIndex: d,
      degreeNumber: d + 1,
      scaleDegreeLabel: degreeLabels[d],
      roman,
      rootSpec,
      chordId,
      chordDef,
      chordLabel,
      chordNotes,
      harmonicFunction,
      functionLabel: FUNCTION_LABELS[harmonicFunction],
      beginnerTag: getBeginnerTag(d, chordId),
      derivationText: buildDerivationText(
        keyRootSpec,
        sourceScale,
        d,
        rootSpec,
        chordId,
        chordLabel,
        chordNotes,
        thirdSemi,
        fifthSemi,
        mode,
      ),
      isTensionRare,
      containsCharacteristicNote: characteristicNoteNames.length > 0,
      characteristicNoteNames,
    });
  }

  return {
    keyRootSpec,
    requestedScale: scaleDef,
    sourceScale,
    mode,
    isMappedFromParent,
    mappingNotice,
    chords,
  };
}

const PROGRESSION_PRESETS: Record<string, ProgressionPreset[]> = {
  major: [
    { id: 'maj-1564', name: '流行万能', numeralHint: '1-5-6-4', degrees: [0, 4, 5, 3], minTier: 'beginner' },
    { id: 'maj-1645', name: '经典抒情', numeralHint: '1-6-4-5', degrees: [0, 5, 3, 4], minTier: 'beginner' },
    { id: 'maj-4536251', name: '黄金卡农/日系', numeralHint: '4-5-3-6-2-5-1', degrees: [3, 4, 2, 5, 1, 4, 0], minTier: 'intermediate' },
    { id: 'maj-251', name: '爵士终止', numeralHint: '2-5-1', degrees: [1, 4, 0], minTier: 'intermediate' },
  ],
  minor: [
    { id: 'min-1637', name: '小调史诗', numeralHint: 'i-bVI-bIII-bVII', degrees: [0, 5, 2, 6], minTier: 'beginner' },
    { id: 'min-1451', name: '自然小调终止', numeralHint: 'i-iv-v-i', degrees: [0, 3, 4, 0], minTier: 'beginner' },
    { id: 'min-1765', name: '安达卢西亚下行', numeralHint: 'i-bVII-bVI-v', degrees: [0, 6, 5, 4], minTier: 'intermediate' },
    { id: 'min-251', name: '小调 ii-v-i', numeralHint: 'ii°-v-i', degrees: [1, 4, 0], minTier: 'intermediate' },
  ],
  'harmonic-minor': [
    { id: 'hmin-1451', name: '和声小调强终止', numeralHint: 'i-iv-V-i', degrees: [0, 3, 4, 0], minTier: 'advanced' },
    { id: 'hmin-1645', name: '古典张力', numeralHint: 'i-bVI-iv-V', degrees: [0, 5, 3, 4], minTier: 'advanced' },
    { id: 'hmin-251', name: '小调标准 iiø-V-i', numeralHint: 'ii°-V-i', degrees: [1, 4, 0], minTier: 'advanced' },
  ],
  'melodic-minor': [
    { id: 'mmin-1451', name: '旋律小调上行', numeralHint: 'i-IV-V-i', degrees: [0, 3, 4, 0], minTier: 'advanced' },
    { id: 'mmin-1245', name: '爵士融合色彩', numeralHint: 'i-ii-IV-V', degrees: [0, 1, 3, 4], minTier: 'advanced' },
  ],
  dorian: [
    { id: 'dor-14', name: 'Dorian 标志循环', numeralHint: 'i-IV', degrees: [0, 3], minTier: 'advanced' },
    { id: 'dor-1241', name: 'Funk/融合律动', numeralHint: 'i-ii-IV-i', degrees: [0, 1, 3, 0], minTier: 'advanced' },
  ],
  phrygian: [
    { id: 'phr-12', name: '弗拉明戈半音拉扯', numeralHint: 'i-bII', degrees: [0, 1], minTier: 'advanced' },
    { id: 'phr-1762', name: '西班牙暗色进行', numeralHint: 'i-bVII-bVI-bII', degrees: [0, 6, 5, 1], minTier: 'advanced' },
  ],
  lydian: [
    { id: 'lyd-12', name: 'Lydian 悬浮 Vamp', numeralHint: 'I-II', degrees: [0, 1], minTier: 'advanced' },
    { id: 'lyd-1271', name: '梦幻电影配乐', numeralHint: 'I-II-vii-I', degrees: [0, 1, 6, 0], minTier: 'advanced' },
  ],
  mixolydian: [
    { id: 'mix-174', name: '经典摇滚循环', numeralHint: 'I-bVII-IV', degrees: [0, 6, 3], minTier: 'advanced' },
    { id: 'mix-17', name: 'Mixolydian 律动', numeralHint: 'I-bVII', degrees: [0, 6], minTier: 'advanced' },
  ],
  locrian: [
    { id: 'loc-12', name: 'Locrian 暗黑张力', numeralHint: 'i°-bII', degrees: [0, 1], minTier: 'advanced' },
    { id: 'loc-1421', name: '减五度氛围循环', numeralHint: 'i°-iv-bII-i°', degrees: [0, 3, 1, 0], minTier: 'advanced' },
  ],
};

export function getProgressionPresets(sourceScaleId: ScaleId): ProgressionPreset[] {
  return PROGRESSION_PRESETS[sourceScaleId] ?? PROGRESSION_PRESETS.major;
}
