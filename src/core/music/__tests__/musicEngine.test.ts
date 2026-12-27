import { describe, expect, it } from 'vitest';
import {
  ROOT_SPECS,
  degreeToJianpu,
  getRootSpecById,
  midiToFreq,
  getFretMidi,
  mod12,
  spellScaleNotes,
  spellChordNotes,
} from '../notes';
import { SCALES, getScaleById } from '../scales';
import {
  CHORDS,
  filterVoicingsForWindow,
  generateChordVoicings,
  getChordById,
  generateTriadVoicings,
  TRIAD_STRING_GROUPS,
} from '../chords';
import {
  CAGED_CHORD_SHAPES,
  OPEN_CHORD_TEMPLATES,
  generateCagedChordVoicings,
  getOpenChordVoicings,
} from '../openChords';
import {
  CHORD_THEORY_GUIDES,
  SCALE_THEORY_GUIDES,
  describeChordContrastDiff,
  getContrastChordIdsForTier,
  getContrastScaleIdsForTier,
} from '../theoryGuide';
import { getChordsForTier, getScalesForTier, isTierUnlocked } from '../proficiency';
import { getDiatonicChords, getProgressionPresets } from '../diatonic';
import { generateCagedPositions, generate3NPSPatterns } from '../systems';
import { PRESET_TUNINGS, DEFAULT_TUNING } from '../tunings';
import type { StringIndex } from '../types';

describe('乐理等音拼写引擎', () => {
  it('F 大调严格输出 Bb 而非 A#', () => {
    const map = spellScaleNotes(getRootSpecById('F'), getScaleById('major'));
    const values = Array.from(map.values());
    expect(values).toContain('Bb');
    expect(values).not.toContain('A#');
    expect(values.sort()).toEqual(['A', 'Bb', 'C', 'D', 'E', 'F', 'G']);
  });

  it('Db 大调输出 5 个降号且字母唯一', () => {
    const map = spellScaleNotes(getRootSpecById('Db'), getScaleById('major'));
    const values = Array.from(map.values());
    expect(values).toEqual(['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
  });

  it('F# 大调正确拼写 E#', () => {
    const map = spellScaleNotes(getRootSpecById('F#'), getScaleById('major'));
    const values = Array.from(map.values());
    expect(values).toContain('E#');
    expect(values).not.toContain('F');
  });

  it('C Dorian 与 G Lydian 等音拼写正确', () => {
    const cDorian = Array.from(spellScaleNotes(getRootSpecById('C'), getScaleById('dorian')).values());
    expect(cDorian).toEqual(['C', 'D', 'Eb', 'F', 'G', 'A', 'Bb']);

    const gLydian = Array.from(spellScaleNotes(getRootSpecById('G'), getScaleById('lydian')).values());
    expect(gLydian).toEqual(['G', 'A', 'B', 'C#', 'D', 'E', 'F#']);
  });

  it('Cm 与 Caug 和弦组成音按真实音程字母推导', () => {
    const cm = Array.from(spellChordNotes(getRootSpecById('C'), getChordById('min')).values());
    expect(cm).toEqual(['C', 'Eb', 'G']);

    const caug = Array.from(spellChordNotes(getRootSpecById('C'), getChordById('aug')).values());
    expect(caug).toEqual(['C', 'E', 'G#']);
  });
});

describe('多调弦 MIDI 与频率换算', () => {
  it('Standard / Drop D / Eb Standard / DADGAD 空弦与 12 品精确', () => {
    const std = PRESET_TUNINGS.find((t) => t.id === 'standard')!;
    const dropD = PRESET_TUNINGS.find((t) => t.id === 'drop-d')!;
    const eb = PRESET_TUNINGS.find((t) => t.id === 'eb-standard')!;
    const dadgad = PRESET_TUNINGS.find((t) => t.id === 'dadgad')!;

    expect(getFretMidi(std, 5, 0)).toBe(40); // E2
    expect(getFretMidi(std, 0, 12)).toBe(76); // E5
    expect(getFretMidi(dropD, 5, 0)).toBe(38); // D2
    expect(getFretMidi(eb, 5, 0)).toBe(39); // Eb2
    expect(getFretMidi(dadgad, 0, 0)).toBe(62); // D4

    expect(Math.abs(midiToFreq(69) - 440)).toBeLessThan(0.01);
    expect(Math.abs(midiToFreq(40) - 82.4069)).toBeLessThan(0.01);
    expect(Math.abs(midiToFreq(57) - 220)).toBeLessThan(0.01);
  });
});

describe('CAGED / 3NPS / 三和弦转位生成器', () => {
  it('12 调在 Standard 与 Drop D 下 CAGED 五把位全部非空且含和弦骨架', () => {
    const major = getScaleById('major');
    const tunings = [DEFAULT_TUNING, PRESET_TUNINGS.find((t) => t.id === 'drop-d')!];

    for (const tuning of tunings) {
      for (let pc = 0; pc < 12; pc++) {
        const patterns = generateCagedPositions(tuning, pc as 0, major, 24);
        expect(patterns).toHaveLength(5);
        for (const p of patterns) {
          expect(p.positions.length).toBeGreaterThan(0);
          expect(p.chordSkeletonKeys.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('7 音音阶 3NPS Pattern 1–7 严格每弦 3 音（共 18 音）且全部在 0..24 品内', () => {
    const res = generate3NPSPatterns(DEFAULT_TUNING, 0, getScaleById('major'), 24);
    expect(res.fallbackMode).toBe('3nps');
    expect(res.patterns).toHaveLength(7);

    for (const pat of res.patterns) {
      expect(pat.positions).toHaveLength(18);
      for (let s = 0; s < 6; s++) {
        const onString = pat.positions.filter((p) => p.stringIndex === s);
        expect(onString).toHaveLength(3);
      }
      for (const p of pat.positions) {
        expect(p.fret).toBeGreaterThanOrEqual(0);
        expect(p.fret).toBeLessThanOrEqual(24);
      }
    }
  });

  it('5 音五声音阶调用 3NPS 安全降级为 2NPS 并附中文提示', () => {
    const res = generate3NPSPatterns(DEFAULT_TUNING, 9, getScaleById('minor-pentatonic'), 24);
    expect(res.fallbackMode).toBe('2nps');
    expect(res.notice).toContain('2NPS');
    expect(res.patterns.length).toBe(5);
  });

  it('相邻三弦 4 组弦 × 3 转位均能产出合法把位（非空弦跨度 <= 4）', () => {
    const cMaj = getChordById('maj');
    for (const group of TRIAD_STRING_GROUPS) {
      const voicings = generateTriadVoicings(DEFAULT_TUNING, 0, cMaj, 18, [group]);
      expect(voicings.length).toBeGreaterThan(0);
      for (const inv of [0, 1, 2] as const) {
        const invList = voicings.filter((v) => v.inversion === inv);
        expect(invList.length).toBeGreaterThan(0);
        for (const v of invList) {
          expect(v.frettedSpan).toBeLessThanOrEqual(4);
          expect(v.positions).toHaveLength(3);
        }
      }
    }
  });
});

describe('新增和弦、音阶、开放指法与乐理速解覆盖校验', () => {
  it('新增 5 种和弦（5/sus2/sus4/add9/dim7）拼写准确且把位非空', () => {
    const cRoot = getRootSpecById('C');
    expect(Array.from(spellChordNotes(cRoot, getChordById('5')).values())).toEqual(['C', 'G']);
    expect(Array.from(spellChordNotes(cRoot, getChordById('sus2')).values())).toEqual(['C', 'D', 'G']);
    expect(Array.from(spellChordNotes(cRoot, getChordById('sus4')).values())).toEqual(['C', 'F', 'G']);
    expect(Array.from(spellChordNotes(cRoot, getChordById('add9')).values())).toEqual(['C', 'E', 'G', 'D']);
    expect(Array.from(spellChordNotes(cRoot, getChordById('dim7')).values())).toEqual(['C', 'Eb', 'Gb', 'Bbb']);

    for (const id of ['5', 'sus2', 'sus4', 'add9', 'dim7'] as const) {
      const voicings = generateChordVoicings(DEFAULT_TUNING, 0, getChordById(id), 15);
      expect(voicings.length).toBeGreaterThan(0);
    }
  });

  it('和声小调与旋律小调在 3NPS 下严格每弦 3 音且拼写正确', () => {
    const aRoot = getRootSpecById('A');
    expect(Array.from(spellScaleNotes(aRoot, getScaleById('harmonic-minor')).values())).toEqual([
      'A', 'B', 'C', 'D', 'E', 'F', 'G#',
    ]);
    expect(Array.from(spellScaleNotes(aRoot, getScaleById('melodic-minor')).values())).toEqual([
      'A', 'B', 'C', 'D', 'E', 'F#', 'G#',
    ]);

    for (const sid of ['harmonic-minor', 'melodic-minor'] as const) {
      const res = generate3NPSPatterns(DEFAULT_TUNING, 9, getScaleById(sid), 24);
      expect(res.fallbackMode).toBe('3nps');
      expect(res.patterns).toHaveLength(7);
      for (const pat of res.patterns) {
        expect(pat.positions).toHaveLength(18);
      }
    }
  });

  it('每条开放和弦模板组成音完整、低音为根音且非标准调弦安全回落为空', () => {
    const dropD = PRESET_TUNINGS.find((t) => t.id === 'drop-d')!;
    const dadgad = PRESET_TUNINGS.find((t) => t.id === 'dadgad')!;

    for (const tpl of OPEN_CHORD_TEMPLATES) {
      const chordDef = getChordById(tpl.chordId);
      const expectedPcs = new Set(chordDef.intervals.map((iv) => mod12(tpl.rootPc + iv)));
      const presentPcs = new Set<number>();
      let bassPc: number | null = null;
      const fretted: number[] = [];

      for (let i = 0; i < 6; i++) {
        const fret = tpl.frets6To1[i];
        if (fret === null) continue;
        const stringIndex = (5 - i) as StringIndex;
        const pc = mod12(getFretMidi(DEFAULT_TUNING, stringIndex, fret));
        if (bassPc === null) bassPc = pc;
        presentPcs.add(pc);
        expect(expectedPcs.has(pc)).toBe(true);
        if (fret > 0) fretted.push(fret);
      }

      expect(bassPc).toBe(tpl.rootPc);
      expect(presentPcs.size).toBe(expectedPcs.size);
      if (fretted.length > 0) {
        expect(Math.max(...fretted) - Math.min(...fretted)).toBeLessThanOrEqual(4);
      }

      expect(getOpenChordVoicings(dropD, tpl.rootPc, chordDef)).toEqual([]);
      expect(getOpenChordVoicings(dadgad, tpl.rootPc, chordDef)).toEqual([]);
    }
  });

  it('简谱转换与乐理速解词典 100% 覆盖全部和弦与音阶', () => {
    expect(degreeToJianpu('R')).toBe('1');
    expect(degreeToJianpu('9')).toBe('2');
    expect(degreeToJianpu('b3')).toBe('b3');
    expect(degreeToJianpu('bb7')).toBe('bb7');

    for (const c of CHORDS) {
      expect(CHORD_THEORY_GUIDES[c.id]).toBeDefined();
      expect(CHORD_THEORY_GUIDES[c.id].formulaJianpu.length).toBeGreaterThan(0);
    }
    for (const s of SCALES) {
      expect(SCALE_THEORY_GUIDES[s.id]).toBeDefined();
      expect(SCALE_THEORY_GUIDES[s.id].formulaJianpu.length).toBeGreaterThan(0);
    }

    const diffs = describeChordContrastDiff(getRootSpecById('B'), 'maj', 'dim');
    expect(diffs.some((d) => d.includes('3 音降半音'))).toBe(true);
    expect(diffs.some((d) => d.includes('5 音降半音'))).toBe(true);
  });

  it('各档位听觉对比列表严格收敛在当前档位已解锁范围内且至少 3 项', () => {
    for (const tier of ['beginner', 'intermediate', 'advanced'] as const) {
      for (const chord of getChordsForTier(tier)) {
        const contrasts = getContrastChordIdsForTier(chord.id, tier);
        expect(contrasts.length).toBeGreaterThanOrEqual(3);
        for (const cid of contrasts) {
          expect(isTierUnlocked(getChordById(cid).tier, tier)).toBe(true);
        }
      }

      for (const scale of getScalesForTier(tier)) {
        const contrasts = getContrastScaleIdsForTier(scale.id, tier);
        expect(contrasts.length).toBeGreaterThanOrEqual(3);
        for (const sid of contrasts) {
          expect(isTierUnlocked(getScaleById(sid).tier, tier)).toBe(true);
        }
      }
    }
  });

  it('CAGED 五把位下 filterVoicingsForWindow 随指型窗口动态联动和弦把位', () => {
    const cases = [
      { rootPc: 0 as const, scaleId: 'major' as const, chordId: 'maj' as const },
      { rootPc: 9 as const, scaleId: 'minor' as const, chordId: 'min' as const },
    ];

    for (const c of cases) {
      const patterns = generateCagedPositions(DEFAULT_TUNING, c.rootPc, getScaleById(c.scaleId), 15);
      const allVoicings = generateChordVoicings(DEFAULT_TUNING, c.rootPc, getChordById(c.chordId), 15);
      const chosenIds = new Set<string>();

      for (const pat of patterns) {
        const res = filterVoicingsForWindow(allVoicings, [pat.minFret, pat.maxFret]);
        expect(res.matchedInWindow).toBe(true);
        expect(res.voicings.length).toBeGreaterThan(0);
        const top = res.voicings[0];
        expect(top.maxFret).toBeGreaterThanOrEqual(pat.minFret);
        expect(top.minFret).toBeLessThanOrEqual(pat.maxFret);
        chosenIds.add(top.id);
      }

      expect(chosenIds.size).toBeGreaterThanOrEqual(4);
    }
  });

  it('CAGED_CHORD_SHAPES 全模板组成音完整且 C/A/G/E/D 五调各自保留 0–3 品开放把位', () => {
    for (const tpl of CAGED_CHORD_SHAPES) {
      const chordDef = getChordById(tpl.chordId);
      for (const shift of [0, 3]) {
        const rootPc = mod12(tpl.openRootPc + shift);
        const expectedPcs = new Set(chordDef.intervals.map((iv) => mod12(rootPc + iv)));
        const presentPcs = new Set<number>();
        let bassPc: number | null = null;
        const fretted: number[] = [];

        for (let i = 0; i < 6; i++) {
          const offset = tpl.offsets6To1[i];
          if (offset === null) continue;
          const stringIndex = (5 - i) as StringIndex;
          const fret = offset + shift;
          const pc = mod12(getFretMidi(DEFAULT_TUNING, stringIndex, fret));
          if (bassPc === null) bassPc = pc;
          presentPcs.add(pc);
          expect(expectedPcs.has(pc)).toBe(true);
          if (fret > 0) fretted.push(fret);
        }

        expect(bassPc).toBe(rootPc);
        expect(presentPcs.size).toBe(expectedPcs.size);
        if (fretted.length > 0) {
          expect(Math.max(...fretted) - Math.min(...fretted)).toBeLessThanOrEqual(4);
        }
      }
    }

    // 五个经典开放大调（C/A/G/E/D）的同名指型必须落在 0 品开放把位
    const openKeys = [
      { rootPc: 0 as const, shape: 'C' as const },
      { rootPc: 9 as const, shape: 'A' as const },
      { rootPc: 7 as const, shape: 'G' as const },
      { rootPc: 4 as const, shape: 'E' as const },
      { rootPc: 2 as const, shape: 'D' as const },
    ];
    for (const k of openKeys) {
      const patterns = generateCagedPositions(DEFAULT_TUNING, k.rootPc, getScaleById('major'), 15);
      const pat = patterns.find((p) => p.shape === k.shape)!;
      expect(pat.minFret).toBe(0);
      const allVoicings = generateChordVoicings(DEFAULT_TUNING, k.rootPc, getChordById('maj'), 15, {
        includeOpenShapes: true,
        includeCagedShapes: true,
      });
      const res = filterVoicingsForWindow(allVoicings, [pat.minFret, pat.maxFret], k.shape);
      expect(res.voicings[0].isOpenShape).toBe(true);
      expect(res.voicings[0].cagedShape).toBe(k.shape);
    }

    // C 大调 15 品内全部 5 个 CAGED 指型均可匹配同名全指型把位
    const cPatterns = generateCagedPositions(DEFAULT_TUNING, 0, getScaleById('major'), 15);
    const cAll = generateChordVoicings(DEFAULT_TUNING, 0, getChordById('maj'), 15, {
      includeOpenShapes: true,
      includeCagedShapes: true,
    });
    for (const shape of ['C', 'A', 'G', 'E', 'D'] as const) {
      const pat = cPatterns.find((p) => p.shape === shape)!;
      const res = filterVoicingsForWindow(cAll, [pat.minFret, pat.maxFret], shape);
      expect(res.voicings[0].cagedShape).toBe(shape);
    }
  });

  it('CAGED practicalOnly 过滤高难度大横按并启用 4 弦实用精简把位', () => {
    // 不传 practicalOnly 时必须屏蔽 movableOnly 片段，避免影响 ExploreView 全指型展示
    const cFullOnly = generateCagedChordVoicings(DEFAULT_TUNING, 0, getChordById('maj'), 15);
    expect(cFullOnly.every((v) => !v.id.includes('-frag-'))).toBe(true);

    // practicalOnly 开启时严禁出现 stretch 把位
    const cPractical = generateCagedChordVoicings(DEFAULT_TUNING, 0, getChordById('maj'), 12, {
      practicalOnly: true,
    });
    expect(cPractical.length).toBeGreaterThan(0);
    expect(cPractical.every((v) => v.playability !== 'stretch')).toBe(true);
    expect(cPractical.every((v) => v.rootStringIndex !== undefined)).toBe(true);
    expect(cPractical.every((v) => v.frettedSpan <= 3)).toBe(true);

    // C 大调高把位 G 型应返回 4 弦实用片段 8-7-5-5-x-x
    const cGFrag = cPractical.find((v) => v.cagedShape === 'G' && !v.isOpenShape);
    expect(cGFrag).toBeDefined();
    expect(cGFrag!.positions).toHaveLength(4);
    expect(cGFrag!.positions.map((p) => p.fret)).toEqual([8, 7, 5, 5]);

    // 全部 5 类 CAGED 和弦 × 12 调在 12 品内均至少有 2 个实用把位
    const cagedChords = ['maj', 'min', '7', 'maj7', 'm7'] as const;
    for (const cid of cagedChords) {
      const def = getChordById(cid);
      for (let pc = 0; pc < 12; pc++) {
        const list = generateChordVoicings(DEFAULT_TUNING, pc as 0, def, 12, {
          voicingStyle: 'caged',
          cagedPracticalOnly: true,
        });
        expect(list.length).toBeGreaterThanOrEqual(2);
        expect(list.every((v) => v.playability !== 'stretch')).toBe(true);
      }
    }
  });
});

describe('调内顺阶和弦推演与 CAGED 联动', () => {
  it('C / F / B / F# 大调三和弦与七和弦拼写与罗马数字严格准确', () => {
    const cMaj = getDiatonicChords(getRootSpecById('C'), getScaleById('major'), 'triad');
    expect(cMaj.isMappedFromParent).toBe(false);
    expect(cMaj.chords.map((c) => c.chordLabel)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(cMaj.chords.map((c) => c.roman)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
    expect(cMaj.chords[1].chordNotes).toEqual(['D', 'F', 'A']);
    expect(cMaj.chords[1].derivationText).toContain('Dm');
    expect(cMaj.chords[6].isTensionRare).toBe(true);

    const cMaj7 = getDiatonicChords(getRootSpecById('C'), getScaleById('major'), 'seventh');
    expect(cMaj7.chords.map((c) => c.chordLabel)).toEqual([
      'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5',
    ]);

    const fMaj = getDiatonicChords(getRootSpecById('F'), getScaleById('major'), 'triad');
    expect(fMaj.chords.map((c) => c.chordLabel)).toEqual(['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'Edim']);

    const bMaj = getDiatonicChords(getRootSpecById('B'), getScaleById('major'), 'triad');
    expect(bMaj.chords[1].chordLabel).toBe('C#m');
    expect(bMaj.chords[6].chordLabel).toBe('A#dim');

    const fsMaj = getDiatonicChords(getRootSpecById('F#'), getScaleById('major'), 'triad');
    expect(fsMaj.chords[6].chordLabel).toBe('E#dim');
    expect(fsMaj.chords[6].chordNotes).toEqual(['E#', 'G#', 'B']);
  });

  it('A 自然小调、和声小调与旋律小调顺阶七和弦全部精准匹配', () => {
    const aRoot = getRootSpecById('A');
    const natMin = getDiatonicChords(aRoot, getScaleById('minor'), 'triad');
    expect(natMin.chords.map((c) => c.chordLabel)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
    expect(natMin.chords[1].isTensionRare).toBe(true);
    expect(natMin.chords[6].isTensionRare).toBe(false);

    const harmMin7 = getDiatonicChords(aRoot, getScaleById('harmonic-minor'), 'seventh');
    expect(harmMin7.chords.map((c) => c.chordLabel)).toEqual([
      'Am(maj7)', 'Bm7b5', 'Cmaj7#5', 'Dm7', 'E7', 'Fmaj7', 'G#dim7',
    ]);

    const melMin7 = getDiatonicChords(aRoot, getScaleById('melodic-minor'), 'seventh');
    expect(melMin7.chords[0].chordLabel).toBe('Am(maj7)');
    expect(melMin7.chords[2].chordLabel).toBe('Cmaj7#5');
    expect(melMin7.chords[3].chordLabel).toBe('D7');
    expect(melMin7.chords[4].chordLabel).toBe('E7');
  });

  it('教会调式正确标记含特征音的色彩和弦', () => {
    const dDorian = getDiatonicChords(getRootSpecById('D'), getScaleById('dorian'), 'triad');
    expect(dDorian.chords[3].chordLabel).toBe('G');
    expect(dDorian.chords[3].containsCharacteristicNote).toBe(true);

    const cLydian = getDiatonicChords(getRootSpecById('C'), getScaleById('lydian'), 'triad');
    expect(cLydian.chords[1].chordLabel).toBe('D');
    expect(cLydian.chords[1].containsCharacteristicNote).toBe(true);

    const gMixo = getDiatonicChords(getRootSpecById('G'), getScaleById('mixolydian'), 'triad');
    expect(gMixo.chords[6].chordLabel).toBe('F');
    expect(gMixo.chords[6].containsCharacteristicNote).toBe(true);
  });

  it('五声音阶与小调布鲁斯自动映射母调并给出中文提示', () => {
    const majPent = getDiatonicChords(getRootSpecById('C'), getScaleById('major-pentatonic'), 'triad');
    expect(majPent.isMappedFromParent).toBe(true);
    expect(majPent.sourceScale.id).toBe('major');
    expect(majPent.mappingNotice).toContain('自然大调');
    expect(majPent.chords.map((c) => c.chordLabel)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);

    const minBlues = getDiatonicChords(getRootSpecById('A'), getScaleById('minor-blues'), 'triad');
    expect(minBlues.isMappedFromParent).toBe(true);
    expect(minBlues.sourceScale.id).toBe('minor');
    expect(minBlues.mappingNotice).toContain('自然小调');
  });

  it('13 调 × 12 音阶 × 三/七和弦全部 12 品有可用把位，且进行预设均合法', () => {
    for (const scale of SCALES) {
      for (const mode of ['triad', 'seventh'] as const) {
        for (const root of ROOT_SPECS) {
          const ctx = getDiatonicChords(root, scale, mode);
          expect(ctx.chords).toHaveLength(7);
          for (const entry of ctx.chords) {
            const voicings = generateChordVoicings(
              DEFAULT_TUNING,
              entry.rootSpec.pitchClass,
              entry.chordDef,
              12,
              {
                includeOpenShapes: true,
                includeCagedShapes: false,
                onlyRootPosition: false,
              },
            );
            expect(voicings.length).toBeGreaterThan(0);
            if (mode === 'triad') {
              const rootPos = generateChordVoicings(
                DEFAULT_TUNING,
                entry.rootSpec.pitchClass,
                entry.chordDef,
                12,
                {
                  includeOpenShapes: true,
                  includeCagedShapes: false,
                  onlyRootPosition: true,
                },
              );
              expect(rootPos.length).toBeGreaterThan(0);
            }
          }
        }
      }
      const presets = getProgressionPresets(scale.intervals.length === 7 ? scale.id : 'major');
      expect(presets.length).toBeGreaterThanOrEqual(2);
      for (const p of presets) {
        for (const d of p.degrees) {
          expect(d).toBeGreaterThanOrEqual(0);
          expect(d).toBeLessThanOrEqual(6);
        }
      }
    }
  });

  it('C 大调非主音顺阶和弦（Dm / F / G / Am）在 C型(0-3) 与 G型(4-8) 窗口内均匹配就近把位', () => {
    const cMaj = getDiatonicChords(getRootSpecById('C'), getScaleById('major'), 'triad');
    const cPatterns = generateCagedPositions(DEFAULT_TUNING, 0, getScaleById('major'), 15);
    const windows = [
      cPatterns.find((p) => p.shape === 'C')!,
      cPatterns.find((p) => p.shape === 'G')!,
    ];

    for (const degIdx of [1, 3, 4, 5]) {
      const entry = cMaj.chords[degIdx];
      const all = generateChordVoicings(DEFAULT_TUNING, entry.rootSpec.pitchClass, entry.chordDef, 15, {
        includeOpenShapes: true,
        includeCagedShapes: true,
      });
      for (const pat of windows) {
        const res = filterVoicingsForWindow(all, [pat.minFret, pat.maxFret], undefined);
        expect(res.matchedInWindow).toBe(true);
        expect(res.voicings.length).toBeGreaterThan(0);
        const top = res.voicings[0];
        expect(top.maxFret).toBeGreaterThanOrEqual(pat.minFret);
        expect(top.minFret).toBeLessThanOrEqual(pat.maxFret);
      }
    }
  });

  it('mMaj7 与 maj7#5 拼写、乐理速解词典与档位过滤完整', () => {
    const cRoot = getRootSpecById('C');
    expect(Array.from(spellChordNotes(cRoot, getChordById('mMaj7')).values())).toEqual([
      'C', 'Eb', 'G', 'B',
    ]);
    expect(Array.from(spellChordNotes(cRoot, getChordById('maj7#5')).values())).toEqual([
      'C', 'E', 'G#', 'B',
    ]);
    expect(CHORD_THEORY_GUIDES.mMaj7).toBeDefined();
    expect(CHORD_THEORY_GUIDES['maj7#5']).toBeDefined();

    for (const tier of ['beginner', 'intermediate'] as const) {
      expect(isTierUnlocked(getChordById('mMaj7').tier, tier)).toBe(false);
      expect(isTierUnlocked(getChordById('maj7#5').tier, tier)).toBe(false);
    }
  });
});
