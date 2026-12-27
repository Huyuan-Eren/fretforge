import {
  formatMidiNoteName,
  getFretMidi,
  getRootSpecById,
  isNaturalPitchClass,
  mod12,
  spellChordNotes,
  spellScaleNotes,
} from '../music/notes';
import { crossesBStringBoundary, getIntervalInfo } from '../music/intervals';
import { formatChordDisplayName, getChordById, generateChordVoicings } from '../music/chords';
import { getScaleById } from '../music/scales';
import { generateCagedPositions } from '../music/systems';
import { getChordTheoryGuide, getScaleTheoryGuide } from '../music/theoryGuide';
import type {
  CagedShapeName,
  ChordDefinition,
  ChordVoicing,
  FretPosition,
  ProficiencyLevel,
  RootSpec,
  StringIndex,
  TuningPreset,
} from '../music/types';
import { getDefaultDrillConfigForTier } from './curriculum';
import { cellKey, computePriorityWeight, intervalKey, parseCellKey, pickWeighted, chordKey, scaleCharKey } from './srs';
import type { DrillConfig, DrillQuestion, InputMode, MemoryItemStats } from './types';

function clampRange(range: [number, number]): [number, number] {
  const min = Math.max(0, Math.min(24, Math.min(range[0], range[1])));
  const max = Math.max(min, Math.min(24, Math.max(range[0], range[1])));
  return [min, max];
}

function makeFocusRange(frets: number[]): [number, number] {
  if (frets.length === 0) return [0, 6];
  const min = Math.max(0, Math.min(...frets) - 1);
  const max = Math.min(24, Math.max(...frets) + 1);
  if (max - min < 5) {
    const expandedMax = Math.min(24, min + 5);
    return [Math.max(0, expandedMax - 5), expandedMax];
  }
  return [min, max];
}

function generateNoteQuestion(
  config: DrillConfig,
  tuning: TuningPreset,
  statsMap: Record<string, MemoryItemStats>,
  recentIds: Set<string>,
  rng: () => number,
): DrillQuestion {
  const [minFret, maxFret] = clampRange(config.fretRange);
  const strings = config.strings.length > 0 ? config.strings : ([0, 1, 2, 3, 4, 5] as StringIndex[]);
  const candidates: Array<{ stringIndex: StringIndex; fret: number; midi: number; id: string }> = [];

  for (const s of strings) {
    for (let f = minFret; f <= maxFret; f++) {
      const midi = getFretMidi(tuning, s, f);
      if (config.onlyNaturalNotes && !isNaturalPitchClass(mod12(midi))) continue;
      candidates.push({ stringIndex: s, fret: f, midi, id: `note:${s}:${f}` });
    }
  }

  // 若用户选择的弦/品区过窄导致自然音为空集，安全回退为该范围全部候选
  if (candidates.length === 0) {
    for (const s of strings) {
      for (let f = minFret; f <= maxFret; f++) {
        const midi = getFretMidi(tuning, s, f);
        candidates.push({ stringIndex: s, fret: f, midi, id: `note:${s}:${f}` });
      }
    }
  }

  const pool = candidates.filter((c) => !recentIds.has(c.id));
  const finalPool = pool.length > 0 ? pool : candidates;

  const picked = config.smartWeighted
    ? pickWeighted(finalPool, (c) => computePriorityWeight(statsMap[cellKey(c.stringIndex, c.fret)]), rng)
    : finalPool[Math.floor(rng() * finalPool.length)];

  const rootIds = config.rootIds.length > 0 ? config.rootIds : ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'];
  const rootSpec = getRootSpecById(rootIds[Math.floor(rng() * rootIds.length)]);
  const preferFlat = config.onlyNaturalNotes ? false : rootSpec.preferFlat;
  const noteNameWithOct = formatMidiNoteName(picked.midi, preferFlat);
  const noteNamePc = noteNameWithOct.replace(/\d+$/, '');
  const openStringMidi = tuning.stringsMidi[picked.stringIndex];
  const openStringName = formatMidiNoteName(openStringMidi, preferFlat).replace(/\d+$/, '');
  const pos: FretPosition = {
    stringIndex: picked.stringIndex,
    fret: picked.fret,
    midi: picked.midi,
    pitchClass: mod12(picked.midi),
  };

  const landmarkFrets = [0, 3, 5, 7, 12];
  const nearestLandmark = landmarkFrets.reduce((best, lf) =>
    Math.abs(lf - pos.fret) < Math.abs(best - pos.fret) ? lf : best,
  );
  const landmarkName = formatMidiNoteName(openStringMidi + nearestLandmark, preferFlat).replace(/\d+$/, '');
  const landmarkStepDesc =
    pos.fret === nearestLandmark
      ? `刚好在标志品 ${nearestLandmark === 0 ? '空弦' : `${nearestLandmark} 品`}`
      : pos.fret > nearestLandmark
        ? `从 ${nearestLandmark === 0 ? '空弦' : `${nearestLandmark} 品`}（${landmarkName}）向高把位再挪 +${pos.fret - nearestLandmark} 品`
        : `从 ${nearestLandmark} 品（${landmarkName}）向低把位回退 -${nearestLandmark - pos.fret} 品`;
  const noteExplain =
    pos.fret === 0
      ? `${pos.stringIndex + 1} 弦空弦本身就是 ${noteNamePc}（${noteNameWithOct}）。`
      : `${pos.stringIndex + 1} 弦空弦音是 ${openStringName}，向高把位推 ${pos.fret} 个半音（第 ${pos.fret} 品）即得到 ${noteNamePc}（${noteNameWithOct}）。`;

  if (config.inputMode === 'mic') {
    return {
      id: picked.id,
      category: 'note',
      inputMode: 'mic',
      subMode: 'mic-play-note',
      memoryKeys: [cellKey(picked.stringIndex, picked.fret)],
      promptTitle: `弹奏 ${noteNameWithOct}`,
      promptSubtitle: `${picked.stringIndex + 1} 弦 · ${minFret}–${maxFret} 品区域`,
      badgeText: `${picked.stringIndex + 1}弦 / ${noteNameWithOct}`,
      rootId: rootSpec.id,
      rootPc: pos.pitchClass,
      preferFlat,
      anchorPositions: [],
      targetPositions: [pos],
      targetMidis: [pos.midi],
      targetMidiLabels: [noteNameWithOct],
      focusRange: makeFocusRange([pos.fret]),
      hint: `准确音高 ${noteNameWithOct}（目标参考 ${pos.stringIndex + 1} 弦 ${pos.fret} 品）`,
      hintSteps: [
        `先回想 ${pos.stringIndex + 1} 弦空弦音是 ${openStringName}，顺着音名顺序（E-F 与 B-C 之间只隔 1 品，其余隔 2 品）推算。`,
        `参考位置：${landmarkStepDesc}，即第 ${pos.fret} 品。`,
      ],
      explanation: noteExplain,
      attributionCells: [{ stringIndex: pos.stringIndex, fret: pos.fret }],
    };
  }

  if (config.noteSubMode === 'name-note') {
    return {
      id: `${picked.id}:name`,
      category: 'note',
      inputMode: 'click',
      subMode: 'name-note',
      memoryKeys: [cellKey(picked.stringIndex, picked.fret)],
      promptTitle: '识别高亮品格的音名',
      promptSubtitle: `${picked.stringIndex + 1} 弦 · ${picked.fret === 0 ? '空弦' : `第 ${picked.fret} 品`}`,
      badgeText: `${picked.stringIndex + 1}弦${picked.fret}品`,
      rootId: rootSpec.id,
      rootPc: pos.pitchClass,
      preferFlat,
      anchorPositions: [pos],
      targetPositions: [pos],
      expectedPitchClass: pos.pitchClass,
      expectedNoteLabel: noteNamePc,
      targetMidis: [pos.midi],
      targetMidiLabels: [noteNameWithOct],
      focusRange: makeFocusRange([pos.fret]),
      hint: `可利用 ${pos.stringIndex + 1} 弦空弦音 ${openStringName} 向上推算`,
      hintSteps: [
        `锚点提示：${pos.stringIndex + 1} 弦空弦是 ${openStringName}，记住 E-F 与 B-C 相邻只差 1 品。`,
        `推导线索：${landmarkStepDesc}。`,
      ],
      explanation: noteExplain,
      attributionCells: [{ stringIndex: pos.stringIndex, fret: pos.fret }],
    };
  }

  return {
    id: `${picked.id}:find`,
    category: 'note',
    inputMode: 'click',
    subMode: 'find-fret',
    memoryKeys: [cellKey(picked.stringIndex, picked.fret)],
    promptTitle: `在 ${picked.stringIndex + 1} 弦找出音 ${noteNamePc}`,
    promptSubtitle: `限定范围：${minFret}–${maxFret} 品${config.onlyNaturalNotes ? ' · 仅自然音' : ''}`,
    badgeText: `${picked.stringIndex + 1}弦 · ${noteNamePc}`,
    rootId: rootSpec.id,
    rootPc: pos.pitchClass,
    preferFlat,
    anchorPositions: [],
    targetPositions: [pos],
    targetMidis: [pos.midi],
    targetMidiLabels: [noteNameWithOct],
    focusRange: makeFocusRange([pos.fret]),
    hint: `记住 ${picked.stringIndex + 1} 弦空弦音 ${openStringName} 作为锚点`,
    hintSteps: [
      `记住 ${picked.stringIndex + 1} 弦空弦是 ${openStringName}，按自然音半音关系（B-C、E-F 隔 1 品，其余隔 2 品）往高品推。`,
      `参考位置：${landmarkStepDesc}（第 ${pos.fret} 品）。`,
    ],
    explanation: noteExplain,
    attributionCells: [{ stringIndex: pos.stringIndex, fret: pos.fret }],
  };
}

function generateIntervalQuestion(
  config: DrillConfig,
  tuning: TuningPreset,
  statsMap: Record<string, MemoryItemStats>,
  recentIds: Set<string>,
  rng: () => number,
): DrillQuestion {
  const [minFret, maxFret] = clampRange(config.fretRange);
  const allowedIntervals =
    config.intervalSemitones.length > 0 ? config.intervalSemitones : [3, 4, 5, 7, 9, 10, 11];

  interface IntervalCandidate {
    anchor: FretPosition;
    target: FretPosition;
    semitones: number;
    crossB: boolean;
    id: string;
  }

  const candidates: IntervalCandidate[] = [];
  for (let sA = 1; sA <= 5; sA++) {
    const anchorStr = sA as StringIndex;
    for (let fA = minFret; fA <= maxFret; fA++) {
      const midiA = getFretMidi(tuning, anchorStr, fA);
      const pcA = mod12(midiA);

      for (let sT = 0; sT < sA; sT++) {
        const targetStr = sT as StringIndex;
        const crossB = crossesBStringBoundary(anchorStr, targetStr);
        if (config.focusBStringShift && !crossB) continue;

        for (const semi of allowedIntervals) {
          const targetMidi = midiA + semi;
          const targetFret = targetMidi - tuning.stringsMidi[targetStr];
          if (targetFret < minFret || targetFret > maxFret) continue;
          if (Math.abs(targetFret - fA) > 4) continue;

          candidates.push({
            anchor: { stringIndex: anchorStr, fret: fA, midi: midiA, pitchClass: pcA },
            target: {
              stringIndex: targetStr,
              fret: targetFret,
              midi: targetMidi,
              pitchClass: mod12(targetMidi),
            },
            semitones: semi,
            crossB,
            id: `iv:${anchorStr}:${fA}->${targetStr}:${targetFret}`,
          });
        }
      }
    }
  }

  // 若用户选的品区或弦组过窄导致空集，放宽品差并取消 2 弦强制限制兜底
  if (candidates.length === 0) {
    const fallbackAnchor: FretPosition = {
      stringIndex: 3,
      fret: Math.min(20, Math.max(0, minFret + 2)),
      midi: getFretMidi(tuning, 3, Math.min(20, Math.max(0, minFret + 2))),
      pitchClass: mod12(getFretMidi(tuning, 3, Math.min(20, Math.max(0, minFret + 2)))),
    };
    const semi = allowedIntervals[0];
    const tMidi = fallbackAnchor.midi + semi;
    const tFret = Math.max(0, Math.min(24, tMidi - tuning.stringsMidi[1]));
    candidates.push({
      anchor: fallbackAnchor,
      target: {
        stringIndex: 1,
        fret: tFret,
        midi: getFretMidi(tuning, 1, tFret),
        pitchClass: mod12(getFretMidi(tuning, 1, tFret)),
      },
      semitones: semi,
      crossB: true,
      id: `iv:fallback:${semi}:${tFret}`,
    });
  }

  const pool = candidates.filter((c) => !recentIds.has(c.id));
  const finalPool = pool.length > 0 ? pool : candidates;
  const picked = config.smartWeighted
    ? pickWeighted(
        finalPool,
        (c) =>
          (computePriorityWeight(statsMap[intervalKey(c.semitones, c.crossB)]) +
            computePriorityWeight(statsMap[cellKey(c.target.stringIndex, c.target.fret)])) /
          2,
        rng,
      )
    : finalPool[Math.floor(rng() * finalPool.length)];

  const info = getIntervalInfo(picked.semitones);
  const anchorLabel = formatMidiNoteName(picked.anchor.midi, false);
  const targetLabel = formatMidiNoteName(picked.target.midi, false);

  const fretOffset = picked.target.fret - picked.anchor.fret;
  const fretOffsetText =
    fretOffset === 0 ? '与根音同品' : fretOffset > 0 ? `比根音高 ${fretOffset} 品` : `比根音低 ${Math.abs(fretOffset)} 品`;

  return {
    id: picked.id,
    category: 'interval',
    inputMode: config.inputMode,
    subMode: picked.crossB ? 'interval-bshift' : 'interval-std',
    memoryKeys: [
      intervalKey(picked.semitones, picked.crossB),
      cellKey(picked.target.stringIndex, picked.target.fret),
    ],
    promptTitle:
      config.inputMode === 'mic'
        ? `从 ${anchorLabel} 出发，弹奏 ${info.chineseName} (${info.short})`
        : `在 ${picked.target.stringIndex + 1} 弦找出根音的 ${info.chineseName} (${info.short})`,
    promptSubtitle: `根音锚点：${picked.anchor.stringIndex + 1} 弦 ${picked.anchor.fret} 品 (${anchorLabel})${picked.crossB ? ' · 跨 2 弦偏移' : ''}`,
    badgeText: picked.crossB ? `${info.short} · B弦偏移` : `${info.short}`,
    rootId: 'C',
    rootPc: picked.anchor.pitchClass,
    preferFlat: false,
    anchorPositions: [picked.anchor],
    targetPositions: [picked.target],
    targetMidis: [picked.target.midi],
    targetMidiLabels: [targetLabel],
    focusRange: makeFocusRange([picked.anchor.fret, picked.target.fret]),
    hint: picked.crossB
      ? '跨越 3 弦–2 弦边界（大三度间距），视觉几何位置需向高把位多偏移 +1 品。'
      : `目标距根音 +${picked.semitones} 个半音。`,
    hintSteps: [
      picked.crossB
        ? `${info.chineseName}（${info.short}）距根音 +${picked.semitones} 个半音；注意跨过了 3 弦–2 弦（大三度间距），形状比普通相邻弦要向右多挪 +1 品。`
        : `${info.chineseName}（${info.short}）等于根音向上 +${picked.semitones} 个半音。`,
      `在 ${picked.target.stringIndex + 1} 弦上找：${fretOffsetText}，目标音为 ${targetLabel}。`,
    ],
    explanation: `从 ${picked.anchor.stringIndex + 1} 弦 ${picked.anchor.fret} 品（${anchorLabel}）出发，向上 +${picked.semitones} 半音是 ${targetLabel}${picked.crossB ? '；因跨越 3→2 弦（4 半音间距），位置需额外 +1 品' : ''}，落在 ${picked.target.stringIndex + 1} 弦 ${picked.target.fret} 品。`,
    attributionCells: [{ stringIndex: picked.target.stringIndex, fret: picked.target.fret }],
  };
}

const CAGED_SHAPE_ORDER: Record<CagedShapeName, number> = {
  C: 0,
  A: 1,
  G: 2,
  E: 3,
  D: 4,
};

function buildChordDrillQuestion(
  config: DrillConfig,
  rootSpec: RootSpec,
  chordDef: ChordDefinition,
  voicing: ChordVoicing,
  opts?: { chainIndex?: number; chainTotal?: number; isCagedFallback?: boolean },
): DrillQuestion {
  const chordSpelling = spellChordNotes(rootSpec, chordDef);
  const sortedPos = [...voicing.positions].sort((a, b) => a.midi - b.midi);
  const seenMidis = new Set<number>();
  const targetMidis: number[] = [];
  const midiLabels: string[] = [];
  for (const p of sortedPos) {
    if (seenMidis.has(p.midi)) continue;
    seenMidis.add(p.midi);
    targetMidis.push(p.midi);
    const name =
      chordSpelling.get(p.pitchClass) ??
      formatMidiNoteName(p.midi, rootSpec.preferFlat).replace(/\d+$/, '');
    const oct = Math.floor(p.midi / 12) - 1;
    midiLabels.push(`${name}${oct}`);
  }

  const chordTitle = `${rootSpec.label}${chordDef.symbol}`;
  const bilingualTitle = formatChordDisplayName(rootSpec.label, chordDef);
  const guide = getChordTheoryGuide(chordDef.id);
  const spellingSummary = chordDef.degreeLabels
    .map(
      (d, i) => `${d}(${chordSpelling.get(mod12(rootSpec.pitchClass + chordDef.intervals[i])) ?? ''})`,
    )
    .join(' ');
  const positionSummary = sortedPos
    .map((p) => `${p.stringIndex + 1}弦${p.fret === 0 ? '空弦' : `${p.fret}品`}`)
    .join('、');

  const isCagedMode = config.chordVoicingStyle === 'caged';
  const hasCagedShape = Boolean(voicing.cagedShape);
  const showRootAnchor = Boolean(
    isCagedMode && config.cagedShowRootAnchor && hasCagedShape && sortedPos.length > 1,
  );
  const bassPos = sortedPos[0];
  const rootStrNum = (voicing.rootStringIndex ?? bassPos.stringIndex) + 1;
  const bassFretText = bassPos.fret === 0 ? '空弦' : ` ${bassPos.fret} 品`;

  const anchorPositions = showRootAnchor ? [bassPos] : [];
  const targetPositions =
    showRootAnchor && config.inputMode === 'click' ? sortedPos.slice(1) : sortedPos;

  const fallbackPrefix =
    !hasCagedShape && opts?.isCagedFallback
      ? '非标准调弦或当前和弦无 CAGED 模板，已回落动态把位 · '
      : '';

  const promptTitle = hasCagedShape
    ? config.inputMode === 'mic'
      ? `分解弹奏 ${bilingualTitle} · ${voicing.cagedShape}型把位`
      : `构建 ${bilingualTitle} · ${voicing.cagedShape}型把位`
    : config.inputMode === 'mic'
      ? `分解弹奏 ${bilingualTitle}（${voicing.inversionLabel}）`
      : `构建 ${bilingualTitle}（${voicing.inversionLabel}）`;

  const promptSubtitle = hasCagedShape
    ? `${rootStrNum}弦根音 · ${voicing.minFret}–${voicing.maxFret} 品区域 · ${voicing.stringGroupLabel} · 简谱公式 ${guide.formulaJianpu}`
    : `${fallbackPrefix}${voicing.stringGroupLabel} · ${voicing.minFret}–${voicing.maxFret} 品区域 · 简谱公式 ${guide.formulaJianpu}`;

  const badgeText = hasCagedShape
    ? opts?.chainIndex && opts?.chainTotal
      ? `${chordTitle} · 串练 ${opts.chainIndex}/${opts.chainTotal} · ${voicing.cagedShape}型`
      : `${chordTitle} · ${voicing.cagedShape}型${voicing.isOpenShape ? '开放' : ''}`
    : `${chordTitle} · ${voicing.inversionLabel}`;

  const hint = showRootAnchor
    ? config.inputMode === 'mic'
      ? `已标出 ${rootStrNum} 弦${bassFretText}低音根音，请从低音到高音依次拨响全部 ${targetMidis.length} 个组成音。`
      : `已预亮 ${rootStrNum} 弦${bassFretText}低音根音，请点亮其余 ${targetPositions.length} 个组成音位。`
    : config.inputMode === 'mic'
      ? '请从低音到高音依次拨响各组成音，每确认一个音即点亮一个槽位。'
      : `在 ${voicing.stringGroupLabel} 上点亮全部 ${targetPositions.length} 个组成音位。`;

  const hintStep1 = hasCagedShape
    ? `${voicing.cagedShape}型把位根音位于 ${rootStrNum} 弦${bassFretText}；简谱公式 ${guide.formulaJianpu}（${guide.mood}）。${voicing.fingerHint ? `按法提示：${voicing.fingerHint}` : guide.summary}`
    : `简谱公式：${guide.formulaJianpu}（${guide.mood}）。${voicing.fingerHint ? `按法提示：${voicing.fingerHint}` : guide.summary}`;

  return {
    id: voicing.id,
    category: 'chord',
    inputMode: config.inputMode,
    subMode: config.inputMode === 'mic' ? 'chord-arpeggio' : 'chord-build',
    memoryKeys: [
      chordKey(chordDef.id, voicing.inversion),
      ...sortedPos.map((p) => cellKey(p.stringIndex, p.fret)),
    ],
    promptTitle,
    promptSubtitle,
    badgeText,
    rootId: rootSpec.id,
    rootPc: rootSpec.pitchClass,
    preferFlat: rootSpec.preferFlat,
    anchorPositions,
    targetPositions,
    targetMidis,
    targetMidiLabels: midiLabels,
    focusRange: makeFocusRange(sortedPos.map((p) => p.fret)),
    hint,
    hintSteps: [
      hintStep1,
      `组成音：${spellingSummary}，分布在 ${voicing.stringGroupLabel}（${voicing.minFret}–${voicing.maxFret} 品）。`,
    ],
    explanation: `${bilingualTitle} 的构成公式是 ${guide.formulaJianpu}，实际组成音为 ${spellingSummary}。本次把位在 ${positionSummary}。`,
    theoryRef: { kind: 'chord', chordId: chordDef.id, rootId: rootSpec.id },
    mutedStrings: voicing.mutedStrings,
    attributionCells: sortedPos.map((p) => ({ stringIndex: p.stringIndex, fret: p.fret })),
  };
}

export interface CagedChordChainResult {
  groupKey: string;
  questions: DrillQuestion[];
}

/**
 * 同和弦 CAGED 串练题组生成器：锁定同一 (rootId, chordId)，
 * 按品位从低到高串联不同 CAGED 指型（每个指型选取 1 个代表把位）。
 */
export function generateCagedChordChain(
  config: DrillConfig,
  tuning: TuningPreset,
  statsMap: Record<string, MemoryItemStats>,
  recentGroupKeys: Set<string> = new Set(),
  rng: () => number = Math.random,
): CagedChordChainResult {
  const [minFret, maxFret] = clampRange(config.fretRange);
  const rootIds = config.rootIds.length > 0 ? config.rootIds : ['C', 'G', 'D', 'A', 'E', 'F'];
  const chordIds =
    config.chordIds.length > 0 ? config.chordIds : (['maj', 'min', '7', 'maj7', 'm7'] as const);

  const combos: Array<{ rootId: string; chordId: (typeof chordIds)[number]; groupKey: string }> = [];
  for (const rootId of rootIds) {
    for (const chordId of chordIds) {
      combos.push({ rootId, chordId, groupKey: `${rootId}:${chordId}` });
    }
  }

  const freshCombos = combos.filter((c) => !recentGroupKeys.has(c.groupKey));
  const pool = freshCombos.length > 0 ? freshCombos : combos;
  const remaining = [...pool];

  while (remaining.length > 0) {
    const picked = config.smartWeighted
      ? pickWeighted(
          remaining,
          (c) => computePriorityWeight(statsMap[chordKey(c.chordId, 0)]),
          rng,
        )
      : remaining[Math.floor(rng() * remaining.length)];

    const idxToRemove = remaining.indexOf(picked);
    if (idxToRemove >= 0) remaining.splice(idxToRemove, 1);

    const rootSpec = getRootSpecById(picked.rootId);
    const chordDef = getChordById(picked.chordId);
    const voicings = generateChordVoicings(
      tuning,
      rootSpec.pitchClass,
      chordDef,
      Math.min(20, maxFret + 3),
      {
        includeOpenShapes: true,
        onlyRootPosition: true,
        voicingStyle: 'caged',
        cagedShapes: config.cagedShapes,
        cagedPracticalOnly: config.cagedPracticalOnly ?? true,
      },
    );

    const filtered = voicings.filter((v) => v.minFret >= minFret && v.maxFret <= maxFret);
    const source =
      filtered.length > 0
        ? filtered
        : voicings.filter((v) => v.minFret >= minFret).length > 0
          ? voicings.filter((v) => v.minFret >= minFret)
          : voicings;
    if (source.length === 0) continue;

    const cagedOnly = source.filter((v) => v.cagedShape != null);
    if (cagedOnly.length > 0) {
      const byShape = new Map<CagedShapeName, ChordVoicing>();
      for (const v of cagedOnly) {
        const shape = v.cagedShape!;
        const existing = byShape.get(shape);
        if (
          !existing ||
          v.minFret < existing.minFret ||
          (v.minFret === existing.minFret && Boolean(v.isOpenShape) && !existing.isOpenShape)
        ) {
          byShape.set(shape, v);
        }
      }

      const selected = Array.from(byShape.values()).sort(
        (a, b) =>
          a.minFret - b.minFret ||
          CAGED_SHAPE_ORDER[a.cagedShape!] - CAGED_SHAPE_ORDER[b.cagedShape!],
      );
      const questions = selected.map((v, idx) =>
        buildChordDrillQuestion(config, rootSpec, chordDef, v, {
          chainIndex: idx + 1,
          chainTotal: selected.length,
        }),
      );
      return { groupKey: picked.groupKey, questions };
    }

    const fallbackVoicing = source[Math.floor(rng() * source.length)];
    return {
      groupKey: picked.groupKey,
      questions: [
        buildChordDrillQuestion(config, rootSpec, chordDef, fallbackVoicing, {
          isCagedFallback: true,
        }),
      ],
    };
  }

  return {
    groupKey: 'fallback',
    questions: [generateChordQuestion(config, tuning, statsMap, new Set(), rng)],
  };
}

function generateChordQuestion(
  config: DrillConfig,
  tuning: TuningPreset,
  statsMap: Record<string, MemoryItemStats>,
  recentIds: Set<string>,
  rng: () => number,
): DrillQuestion {
  const [minFret, maxFret] = clampRange(config.fretRange);
  const rootIds = config.rootIds.length > 0 ? config.rootIds : ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'];
  const chordIds = config.chordIds.length > 0 ? config.chordIds : (['maj', 'min', 'maj7', 'm7', '7'] as const);

  // 多次尝试寻找符合品区条件的动态和弦把位
  for (let attempt = 0; attempt < 24; attempt++) {
    const rootSpec = getRootSpecById(rootIds[Math.floor(rng() * rootIds.length)]);
    const chordDef = getChordById(chordIds[Math.floor(rng() * chordIds.length)]);
    const voicings = generateChordVoicings(tuning, rootSpec.pitchClass, chordDef, Math.min(20, maxFret + 3), {
      includeOpenShapes: config.chordVoicingStyle !== 'movable',
      onlyRootPosition: config.onlyRootPosition,
      voicingStyle: config.chordVoicingStyle,
      cagedShapes: config.cagedShapes,
      cagedPracticalOnly: config.cagedPracticalOnly ?? true,
    });
    const filtered = voicings.filter((v) => v.minFret >= minFret && v.maxFret <= maxFret);
    const source = filtered.length > 0 ? filtered : voicings.filter((v) => v.minFret >= minFret);
    if (source.length === 0) continue;

    const pool = source.filter((v) => !recentIds.has(v.id));
    const finalPool = pool.length > 0 ? pool : source;
    const voicing = config.smartWeighted
      ? pickWeighted(finalPool, (v) => computePriorityWeight(statsMap[chordKey(v.chordId, v.inversion)]), rng)
      : finalPool[Math.floor(rng() * finalPool.length)];

    return buildChordDrillQuestion(config, rootSpec, chordDef, voicing, {
      isCagedFallback: config.chordVoicingStyle === 'caged' && !voicing.cagedShape,
    });
  }

  // 兜底：若极端自定义品区无匹配把位，退化为单音定位
  return generateNoteQuestion({ ...config, category: 'note' }, tuning, statsMap, recentIds, rng);
}

function generateScaleQuestion(
  config: DrillConfig,
  tuning: TuningPreset,
  statsMap: Record<string, MemoryItemStats>,
  recentIds: Set<string>,
  rng: () => number,
): DrillQuestion {
  const rootIds = config.rootIds.length > 0 ? config.rootIds : ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'];
  const scaleIds =
    config.scaleIds.length > 0 ? config.scaleIds : (['dorian', 'lydian', 'mixolydian', 'phrygian', 'minor-blues'] as const);

  const rootSpec = getRootSpecById(rootIds[Math.floor(rng() * rootIds.length)]);
  const scaleDef = config.smartWeighted
    ? getScaleById(pickWeighted(scaleIds, (id) => computePriorityWeight(statsMap[scaleCharKey(id)]), rng))
    : getScaleById(scaleIds[Math.floor(rng() * scaleIds.length)]);

  const caged = generateCagedPositions(tuning, rootSpec.pitchClass, scaleDef, 18);
  const [minCfg, maxCfg] = clampRange(config.fretRange);
  const validBoxes = caged.filter((b) => b.maxFret >= minCfg && b.minFret <= maxCfg);
  const box = (validBoxes.length > 0 ? validBoxes : caged)[Math.floor(rng() * Math.max(1, validBoxes.length || caged.length))];

  const boxInPrimaryOctave = box.positions.filter((p) => p.fret >= box.minFret && p.fret <= box.maxFret);
  const spelling = spellScaleNotes(rootSpec, scaleDef);
  const rootsInBox = boxInPrimaryOctave.filter((p) => p.pitchClass === rootSpec.pitchClass);
  const scaleGuide = getScaleTheoryGuide(scaleDef.id);
  const fullScaleNoteText = scaleDef.intervals
    .map((iv) => spelling.get(mod12(rootSpec.pitchClass + iv)) ?? '')
    .join(' - ');

  if (config.scaleSubMode === 'fill-box') {
    const targetNonRoots = boxInPrimaryOctave.filter((p) => p.pitchClass !== rootSpec.pitchClass).slice(0, 6);
    const id = `scale-box:${rootSpec.id}:${scaleDef.id}:${box.shape}`;
    const sortedTargets = [...targetNonRoots].sort((a, b) => a.midi - b.midi);
    return {
      id: recentIds.has(id) ? `${id}:${Math.floor(rng() * 100)}` : id,
      category: 'scale',
      inputMode: config.inputMode,
      subMode: 'fill-box',
      memoryKeys: [
        scaleCharKey(scaleDef.id),
        ...sortedTargets.map((p) => cellKey(p.stringIndex, p.fret)),
      ],
      promptTitle: `补全 ${rootSpec.label} ${scaleDef.name}（${box.shape} 型把位）`,
      promptSubtitle: `已标出根音 · 在 ${box.minFret}–${box.maxFret} 品内完成指定 ${sortedTargets.length} 个音阶音`,
      badgeText: `${box.shape}型盲填`,
      rootId: rootSpec.id,
      rootPc: rootSpec.pitchClass,
      preferFlat: rootSpec.preferFlat,
      anchorPositions: rootsInBox,
      targetPositions: sortedTargets,
      targetMidis: Array.from(new Set(sortedTargets.map((p) => p.midi))),
      targetMidiLabels: Array.from(new Set(sortedTargets.map((p) => p.midi))).map((m) =>
        formatMidiNoteName(m, rootSpec.preferFlat),
      ),
      focusRange: [box.minFret, Math.max(box.minFret + 5, box.maxFret)],
      hint: `提示音阶：${fullScaleNoteText}`,
      hintSteps: [
        `简谱公式：${scaleGuide.formulaJianpu}。${scaleGuide.characteristicNoteTip}`,
        `${rootSpec.label} ${scaleDef.name} 的全部音名：${fullScaleNoteText}`,
      ],
      explanation: `${rootSpec.label} ${scaleDef.name} 公式为 ${scaleGuide.formulaJianpu}，对应音名 ${fullScaleNoteText}。把位围绕已高亮根音展开。`,
      theoryRef: { kind: 'scale', scaleId: scaleDef.id, rootId: rootSpec.id },
      attributionCells: sortedTargets.map((p) => ({ stringIndex: p.stringIndex, fret: p.fret })),
    };
  }

  // 默认：特征音狙击模式
  const charSet = new Set<number>(scaleDef.characteristicIntervals.map((iv) => mod12(rootSpec.pitchClass + iv)));
  const charTargets = boxInPrimaryOctave.filter((p) => charSet.has(p.pitchClass));
  const targetSubset = charTargets.length > 0 ? charTargets : boxInPrimaryOctave.slice(0, 3);
  const charLabels = scaleDef.characteristicIntervals
    .map((iv) => {
      const idx = scaleDef.intervals.indexOf(iv);
      const deg = idx >= 0 ? scaleDef.degreeLabels[idx] : getIntervalInfo(iv).short;
      const note = spelling.get(mod12(rootSpec.pitchClass + iv)) ?? '';
      return `${deg}(${note})`;
    })
    .join('、');

  const uniqueTargets =
    config.inputMode === 'mic' ? targetSubset.slice(0, Math.min(2, targetSubset.length)) : targetSubset;

  return {
    id: `scale-char:${rootSpec.id}:${scaleDef.id}:${box.shape}`,
    category: 'scale',
    inputMode: config.inputMode,
    subMode: 'characteristic',
    memoryKeys: [
      scaleCharKey(scaleDef.id),
      ...uniqueTargets.map((p) => cellKey(p.stringIndex, p.fret)),
    ],
    promptTitle: `狙击 ${rootSpec.label} ${scaleDef.name} 特征音`,
    promptSubtitle: `${box.shape} 型把位（${box.minFret}–${box.maxFret} 品）· 寻找：${charLabels}`,
    badgeText: `特征音 · ${charLabels}`,
    rootId: rootSpec.id,
    rootPc: rootSpec.pitchClass,
    preferFlat: rootSpec.preferFlat,
    anchorPositions: rootsInBox,
    targetPositions: uniqueTargets,
    targetMidis: Array.from(new Set(uniqueTargets.map((p) => p.midi))),
    targetMidiLabels: Array.from(new Set(uniqueTargets.map((p) => p.midi))).map((m) =>
      formatMidiNoteName(m, rootSpec.preferFlat),
    ),
    focusRange: [box.minFret, Math.max(box.minFret + 5, box.maxFret)],
    hint: `已给出 ${rootSpec.label} 根音锚点，找出该把位内全部特征音 ${charLabels}。`,
    hintSteps: [
      `${scaleGuide.characteristicNoteTip} 简谱公式：${scaleGuide.formulaJianpu}。`,
      `本调特征音为 ${charLabels}；完整音阶：${fullScaleNoteText}`,
    ],
    explanation: `${rootSpec.label} ${scaleDef.name} 的标志性色彩音是 ${charLabels}（${scaleGuide.mood}）。记住它们与高亮根音的相对几何距离。`,
    theoryRef: { kind: 'scale', scaleId: scaleDef.id, rootId: rootSpec.id },
    attributionCells: uniqueTargets.map((p) => ({ stringIndex: p.stringIndex, fret: p.fret })),
  };
}

export function generateNextQuestion(
  config: DrillConfig,
  tuning: TuningPreset,
  statsMap: Record<string, MemoryItemStats>,
  recentIds: Set<string> = new Set(),
  rng: () => number = Math.random,
): DrillQuestion {
  switch (config.category) {
    case 'note':
      return generateNoteQuestion(config, tuning, statsMap, recentIds, rng);
    case 'interval':
      return generateIntervalQuestion(config, tuning, statsMap, recentIds, rng);
    case 'chord':
      return generateChordQuestion(config, tuning, statsMap, recentIds, rng);
    case 'scale':
      return generateScaleQuestion(config, tuning, statsMap, recentIds, rng);
    default:
      return generateNoteQuestion(config, tuning, statsMap, recentIds, rng);
  }
}

/**
 * 一键「智能薄弱专攻」配置生成器：扫描历史记忆库，自动锁定最薄弱的弦与品区。
 */
export function buildSmartFocusConfig(
  statsMap: Record<string, MemoryItemStats>,
  baseConfig: DrillConfig,
  inputMode?: InputMode,
  tier?: ProficiencyLevel,
): DrillConfig {
  const weakCells: Array<{ stringIndex: StringIndex; fret: number; weight: number }> = [];
  for (const stats of Object.values(statsMap)) {
    const parsed = parseCellKey(stats.key);
    if (!parsed) continue;
    const weight = computePriorityWeight(stats);
    weakCells.push({ ...parsed, weight });
  }

  if (weakCells.length === 0) {
    if (tier) {
      return {
        ...getDefaultDrillConfigForTier(tier, inputMode ?? baseConfig.inputMode),
        smartWeighted: true,
      };
    }
    return {
      ...baseConfig,
      inputMode: inputMode ?? baseConfig.inputMode,
      category: 'note',
      strings: [0, 1, 2, 3, 4, 5],
      fretRange: [0, 12],
      smartWeighted: true,
      questionCount: 10,
    };
  }

  weakCells.sort((a, b) => b.weight - a.weight);
  const topWeak = weakCells.slice(0, 8);
  const strings = Array.from(new Set(topWeak.map((c) => c.stringIndex))).sort((a, b) => a - b) as StringIndex[];
  const minFret = Math.max(0, Math.min(...topWeak.map((c) => c.fret)) - 1);
  const maxFret = Math.min(24, Math.max(...topWeak.map((c) => c.fret)) + 1);

  return {
    ...baseConfig,
    inputMode: inputMode ?? baseConfig.inputMode,
    category: 'note',
    strings: strings.length >= 2 ? strings : [0, 1, 2, 3, 4, 5],
    fretRange: [minFret, Math.max(minFret + 4, maxFret)],
    smartWeighted: true,
    questionCount: 10,
  };
}
