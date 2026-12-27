import type {
  CagedPattern,
  CagedShapeName,
  FretPosition,
  NPSPattern,
  NPSResult,
  PitchClass,
  ScaleDefinition,
  StringIndex,
  TuningPreset,
} from './types';
import { getFretMidi, makePositionKey, mod12 } from './notes';

interface CagedAnchorSpec {
  shape: CagedShapeName;
  rootString: StringIndex;
  /** 相对于该根音品位的把位窗口 [minOffset, maxOffset] */
  minOffset: number;
  maxOffset: number;
}

/**
 * CAGED 五把位相对于对应根音弦的几何窗口定义（动态适配任意调性与调弦）。
 */
const CAGED_SPECS: readonly CagedAnchorSpec[] = [
  { shape: 'C', rootString: 4, minOffset: -3, maxOffset: 1 },
  { shape: 'A', rootString: 4, minOffset: -1, maxOffset: 3 },
  { shape: 'G', rootString: 5, minOffset: -3, maxOffset: 1 },
  { shape: 'E', rootString: 5, minOffset: -1, maxOffset: 3 },
  { shape: 'D', rootString: 3, minOffset: -1, maxOffset: 3 },
];

function getTriadSkeletonSet(rootPc: PitchClass, scaleDef: ScaleDefinition): Set<PitchClass> {
  const thirdInterval = scaleDef.quality === 'major' ? 4 : 3;
  const fifthInterval = scaleDef.quality === 'diminished' ? 6 : 7;
  return new Set<PitchClass>([
    rootPc,
    mod12(rootPc + thirdInterval),
    mod12(rootPc + fifthInterval),
  ]);
}

function findLowestFretForPitchClass(
  tuning: TuningPreset,
  stringIndex: StringIndex,
  targetPc: PitchClass,
): number {
  for (let f = 0; f < 12; f++) {
    if (mod12(getFretMidi(tuning, stringIndex, f)) === targetPc) return f;
  }
  return 0;
}

/**
 * 动态计算 CAGED 五把位窗口（含 12 品八度重复），返回音阶把位格及和弦骨架键集合。
 */
export function generateCagedPositions(
  tuning: TuningPreset,
  rootPc: PitchClass,
  scaleDef: ScaleDefinition,
  maxFret = 24,
): CagedPattern[] {
  const scaleSet = new Set<PitchClass>(scaleDef.intervals.map((i) => mod12(rootPc + i)));
  const skeletonSet = getTriadSkeletonSet(rootPc, scaleDef);
  const patterns: CagedPattern[] = [];

  for (const spec of CAGED_SPECS) {
    let baseRootFret = findLowestFretForPitchClass(tuning, spec.rootString, rootPc);
    // 仅当把位需要退至 -2 及以下（无法在开放把位成立，如 A 调的 C 型）才上移八度；
    // 保留 A/E/D 调各自 A/E/D 型（baseRootFret === 0, minOffset === -1）的 0–3 品开放把位。
    if (baseRootFret + spec.minOffset < -1 && baseRootFret + 12 <= maxFret) {
      baseRootFret += 12;
    }

    const windowMin = Math.max(0, baseRootFret + spec.minOffset);
    const windowMax = Math.min(maxFret, baseRootFret + spec.maxOffset);

    const positions: FretPosition[] = [];
    const chordSkeletonKeys: string[] = [];

    for (const octaveShift of [0, 12]) {
      const wMin = windowMin + octaveShift;
      const wMax = windowMax + octaveShift;
      if (wMin > maxFret) continue;
      const clampedMax = Math.min(maxFret, wMax);
      // 第二八度仅在窗口至少保留 3 品有效空间时加入
      if (octaveShift === 12 && clampedMax - wMin < 2) continue;

      for (let s = 0; s < 6; s++) {
        const stringIndex = s as StringIndex;
        for (let fret = wMin; fret <= clampedMax; fret++) {
          const midi = getFretMidi(tuning, stringIndex, fret);
          const pc = mod12(midi);
          if (!scaleSet.has(pc)) continue;
          positions.push({ stringIndex, fret, midi, pitchClass: pc });
          if (skeletonSet.has(pc)) {
            chordSkeletonKeys.push(makePositionKey(stringIndex, fret));
          }
        }
      }
    }

    patterns.push({
      shape: spec.shape,
      anchorFret: baseRootFret,
      minFret: windowMin,
      maxFret: windowMax,
      positions,
      chordSkeletonKeys,
    });
  }

  return patterns.sort((a, b) => a.minFret - b.minFret);
}

/**
 * 3NPS（每弦三音）生成器：
 * - 7 音自然音阶/教会调式：生成 Pattern 1–7，保证每根弦严格 3 个连续音阶音（共 18 音）。
 * - 5 音五声/6 音布鲁斯音阶：安全降级为 2NPS 五把位指型，并返回明确中文提示。
 */
export function generate3NPSPatterns(
  tuning: TuningPreset,
  rootPc: PitchClass,
  scaleDef: ScaleDefinition,
  maxFret = 24,
): NPSResult {
  const isHeptatonic = scaleDef.intervals.length === 7;
  const scaleMidiPcs = scaleDef.intervals.map((i) => mod12(rootPc + i));
  const scaleSet = new Set<PitchClass>(scaleMidiPcs);

  if (!isHeptatonic) {
    // 5 音五声 / 6 音布鲁斯安全降级为 2NPS（主骨架 5 音每弦 2 音）
    const coreIntervals =
      scaleDef.id === 'minor-blues' ? [0, 3, 5, 7, 10] : scaleDef.intervals.slice(0, 5);
    const corePcs = coreIntervals.map((i) => mod12(rootPc + i));
    const coreSet = new Set<PitchClass>(corePcs);
    const patterns: NPSPattern[] = [];

    for (let degIdx = 0; degIdx < corePcs.length; degIdx++) {
      const startPc = corePcs[degIdx];
      let startFret = findLowestFretForPitchClass(tuning, 5, startPc);
      // 尽量保证 5 个把位分布在合理范围
      const positions: FretPosition[] = [];
      let prevLowMidi = tuning.stringsMidi[5] + startFret;

      // 生成每弦 2 个核心五声音（布鲁斯音阶在同一把位窗内补充 b5 蓝调音）
      const boxFrets: number[] = [];
      for (let s = 5; s >= 0; s--) {
        const stringIndex = s as StringIndex;
        const openMidi = tuning.stringsMidi[stringIndex];
        let count = 0;
        let searchMidi = Math.max(openMidi, prevLowMidi);
        const stringPositions: FretPosition[] = [];

        // 第一弦（6弦）从 startFret 起；其余弦找 >= openMidi 且最接近的 2 个五声音
        while (count < 2 && searchMidi - openMidi <= maxFret + 12) {
          const pc = mod12(searchMidi);
          if (coreSet.has(pc)) {
            const fret = searchMidi - openMidi;
            stringPositions.push({ stringIndex, fret, midi: searchMidi, pitchClass: pc });
            boxFrets.push(fret);
            count++;
          }
          searchMidi++;
        }

        if (stringPositions.length > 0) {
          prevLowMidi = stringPositions[stringPositions.length - 1].midi + 1;
          positions.push(...stringPositions);
        }
      }

      // 若是布鲁斯音阶，把位于当前把位跨度内的 b5 音一并补入
      if (scaleDef.id === 'minor-blues' && boxFrets.length > 0) {
        const bluePc = mod12(rootPc + 6);
        const minBox = Math.min(...boxFrets);
        const maxBox = Math.max(...boxFrets);
        for (let s = 5; s >= 0; s--) {
          const stringIndex = s as StringIndex;
          for (let f = Math.max(0, minBox); f <= Math.min(maxFret, maxBox); f++) {
            const midi = getFretMidi(tuning, stringIndex, f);
            if (mod12(midi) === bluePc) {
              positions.push({ stringIndex, fret: f, midi, pitchClass: bluePc });
            }
          }
        }
      }

      // 越界整体上移八度
      if (positions.some((p) => p.fret > maxFret)) {
        const canShiftDown = positions.every((p) => p.fret >= 12);
        if (canShiftDown) {
          for (const p of positions) {
            p.fret -= 12;
            p.midi -= 12;
          }
        }
      }

      const valid = positions.filter((p) => p.fret >= 0 && p.fret <= maxFret);
      const minFret = valid.length ? Math.min(...valid.map((p) => p.fret)) : startFret;
      const maxF = valid.length ? Math.max(...valid.map((p) => p.fret)) : startFret;

      patterns.push({
        index: degIdx + 1,
        label: `把位 ${degIdx + 1}`,
        minFret,
        maxFret: maxF,
        positions: valid,
        degreeLabel: scaleDef.degreeLabels[degIdx] ?? `${degIdx + 1}`,
      });
    }

    return {
      fallbackMode: '2nps',
      notice: `${scaleDef.name}为${scaleDef.intervals.length}音音阶，3NPS（每弦三音）仅适用于七声音阶，已自动切换为经典 2NPS 五把位指型。`,
      patterns: patterns.sort((a, b) => a.minFret - b.minFret),
    };
  }

  // 标准 7 音音阶：严格每弦 3 个连续音阶音，共 18 音
  const patterns: NPSPattern[] = [];

  for (let startDeg = 0; startDeg < 7; startDeg++) {
    const startPc = scaleMidiPcs[startDeg];
    const startFret = findLowestFretForPitchClass(tuning, 5, startPc);

    // 建立连续 MIDI 序列起点（6 弦 startFret）
    let currentMidi = tuning.stringsMidi[5] + startFret;
    const rawPositions: FretPosition[] = [];

    for (let s = 5; s >= 0; s--) {
      const stringIndex = s as StringIndex;
      const openMidi = tuning.stringsMidi[stringIndex];
      let picked = 0;
      let cursor = currentMidi;

      while (picked < 3) {
        const pc = mod12(cursor);
        if (scaleSet.has(pc)) {
          rawPositions.push({
            stringIndex,
            fret: cursor - openMidi,
            midi: cursor,
            pitchClass: pc,
          });
          picked++;
        }
        cursor++;
      }

      // 下一根弦从上一弦最后一个音的下一音阶音继续
      currentMidi = cursor;
    }

    // 若出现负品则整体上移 12 品，确保合法把位
    let minRaw = Math.min(...rawPositions.map((p) => p.fret));
    let maxRaw = Math.max(...rawPositions.map((p) => p.fret));
    if (minRaw < 0) {
      for (const p of rawPositions) {
        p.fret += 12;
        p.midi += 12;
      }
      minRaw += 12;
      maxRaw += 12;
    }
    if (maxRaw > maxFret && minRaw >= 12) {
      for (const p of rawPositions) {
        p.fret -= 12;
        p.midi -= 12;
      }
      minRaw -= 12;
      maxRaw -= 12;
    }

    patterns.push({
      index: startDeg + 1,
      label: `Pattern ${startDeg + 1} (${scaleDef.degreeLabels[startDeg]})`,
      minFret: minRaw,
      maxFret: maxRaw,
      positions: rawPositions,
      degreeLabel: scaleDef.degreeLabels[startDeg],
    });
  }

  return {
    fallbackMode: '3nps',
    patterns: patterns.sort((a, b) => a.minFret - b.minFret || a.index - b.index),
  };
}
