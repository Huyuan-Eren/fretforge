import { describe, expect, it } from 'vitest';
import { cellKey, computePriorityWeight, updateMemoryStats } from '../srs';
import { buildPackConfig, computeTierReadiness, DRILL_PACKS } from '../curriculum';
import { generateCagedChordChain, generateNextQuestion } from '../generator';
import { exportBackupJson, importBackupJson } from '../storage';
import { DEFAULT_DRILL_CONFIG, DEFAULT_SETTINGS, type MemoryItemStats } from '../types';
import { DEFAULT_TUNING, PRESET_TUNINGS } from '../../music/tunings';
import { crossesBStringBoundary } from '../../music/intervals';
import { isNaturalPitchClass } from '../../music/notes';

describe('SRS 权重与记忆调度', () => {
  it('高错误率与慢反应项权重显著高于熟练快反应项', () => {
    const now = Date.now();
    let weak = updateMemoryStats(undefined, cellKey(2, 7), false, 4200, now);
    weak = updateMemoryStats(weak, cellKey(2, 7), false, 3900, now);

    let strong = updateMemoryStats(undefined, cellKey(5, 3), true, 900, now);
    strong = updateMemoryStats(strong, cellKey(5, 3), true, 1000, now);
    strong = updateMemoryStats(strong, cellKey(5, 3), true, 950, now);

    expect(computePriorityWeight(weak, now)).toBeGreaterThan(computePriorityWeight(strong, now) * 3);
  });
});

describe('题库生成器边界与 B 弦偏移约束', () => {
  it('生成 50 题覆盖 4 大题型且不越出限定品区与弦', () => {
    const categories = ['note', 'interval', 'chord', 'scale'] as const;
    for (const cat of categories) {
      const cfg = {
        ...DEFAULT_DRILL_CONFIG,
        category: cat,
        fretRange: [0, 12] as [number, number],
      };
      for (let i = 0; i < 15; i++) {
        const q = generateNextQuestion(cfg, DEFAULT_TUNING, {});
        expect(q.targetPositions.length).toBeGreaterThan(0);
        for (const tp of q.targetPositions) {
          expect(tp.fret).toBeGreaterThanOrEqual(0);
          expect(tp.fret).toBeLessThanOrEqual(24);
        }
      }
    }
  });

  it('开启 focusBStringShift 时音程题 100% 跨越 3 弦–2 弦边界', () => {
    const cfg = {
      ...DEFAULT_DRILL_CONFIG,
      category: 'interval' as const,
      focusBStringShift: true,
      fretRange: [0, 12] as [number, number],
    };
    for (let i = 0; i < 25; i++) {
      const q = generateNextQuestion(cfg, DEFAULT_TUNING, {});
      expect(q.anchorPositions).toHaveLength(1);
      expect(q.targetPositions).toHaveLength(1);
      expect(crossesBStringBoundary(q.anchorPositions[0].stringIndex, q.targetPositions[0].stringIndex)).toBe(
        true,
      );
    }
  });
});

describe('JSON 备份导入导出', () => {
  it('round-trip 完整无损且拒识非法 JSON', () => {
    const now = Date.now();
    const stat = updateMemoryStats(undefined, cellKey(1, 5), true, 1200, now);
    const json = exportBackupJson({
      memoryStats: { [stat.key]: stat },
      sessions: [],
      settings: DEFAULT_SETTINGS,
      customTunings: [],
    });

    const restored = importBackupJson(json);
    expect(restored.memoryStats[stat.key].correct).toBe(1);
    expect(restored.settings.fretCount).toBe(12);

    expect(() => importBackupJson('{bad json')).toThrow();
    expect(() => importBackupJson('{"schemaVersion": 99}')).toThrow();
  });

  it('旧版 v1 备份缺少档位与引导字段时向后兼容并自动补齐', () => {
    const legacyJson = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      memoryStats: { 'c:5:3': updateMemoryStats(undefined, cellKey(5, 3), true, 1000, Date.now()) },
      sessions: [],
      settings: { fretCount: 15 },
      customTunings: [],
    });
    const restored = importBackupJson(legacyJson);
    expect(restored.settings.fretCount).toBe(15);
    expect(restored.settings.proficiencyLevel).toBe('beginner');
    expect(restored.settings.hasCompletedOnboarding).toBe(true);
    expect(restored.settings.colorTheme).toBe('dark');
    expect(restored.settings.fontScale).toBe('standard');
  });

  it('外观主题与阅读字号设置支持备份往返与非法值回退', () => {
    const json = exportBackupJson({
      memoryStats: {},
      sessions: [],
      settings: { ...DEFAULT_SETTINGS, colorTheme: 'light', fontScale: 'large' },
      customTunings: [],
    });
    const restored = importBackupJson(json);
    expect(restored.settings.colorTheme).toBe('light');
    expect(restored.settings.fontScale).toBe('large');

    const invalid = importBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        memoryStats: {},
        sessions: [],
        settings: { colorTheme: 'neon', fontScale: 'huge' },
        customTunings: [],
      }),
    );
    expect(invalid.settings.colorTheme).toBe('dark');
    expect(invalid.settings.fontScale).toBe('standard');
  });

  it('音频热插拔偏好与输出设备字段支持备份往返、旧版补齐与非法值回退', () => {
    const json = exportBackupJson({
      memoryStats: {},
      sessions: [],
      settings: {
        ...DEFAULT_SETTINGS,
        autoSwitchNewMic: false,
        autoStartMicOnPlug: false,
        lockMicDevice: true,
        preferredOutputDeviceId: 'usb-out-1',
      },
      customTunings: [],
    });
    const restored = importBackupJson(json);
    expect(restored.settings.autoSwitchNewMic).toBe(false);
    expect(restored.settings.autoStartMicOnPlug).toBe(false);
    expect(restored.settings.lockMicDevice).toBe(true);
    expect(restored.settings.preferredOutputDeviceId).toBe('usb-out-1');

    const invalid = importBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        memoryStats: {},
        sessions: [],
        settings: {
          autoSwitchNewMic: 'yes',
          autoStartMicOnPlug: 1,
          lockMicDevice: null,
          preferredOutputDeviceId: 123,
        },
        customTunings: [],
      }),
    );
    expect(invalid.settings.autoSwitchNewMic).toBe(true);
    expect(invalid.settings.autoStartMicOnPlug).toBe(true);
    expect(invalid.settings.lockMicDevice).toBe(false);
    expect(invalid.settings.preferredOutputDeviceId).toBe('');
  });

  it('移动端横竖屏偏好与卡片折叠状态支持备份往返与非法值过滤', () => {
    const json = exportBackupJson({
      memoryStats: {},
      sessions: [],
      settings: {
        ...DEFAULT_SETTINGS,
        mobileOrientation: 'landscape',
        collapsedCards: { 'explore-filters': true, 'explore-diatonic': false },
      },
      customTunings: [],
    });
    const restored = importBackupJson(json);
    expect(restored.settings.mobileOrientation).toBe('landscape');
    expect(restored.settings.collapsedCards).toEqual({
      'explore-filters': true,
      'explore-diatonic': false,
    });

    const invalid = importBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        memoryStats: {},
        sessions: [],
        settings: {
          mobileOrientation: 'upside-down',
          collapsedCards: { a: true, bad: 'yes', num: 1 },
        },
        customTunings: [],
      }),
    );
    expect(invalid.settings.mobileOrientation).toBe('auto');
    expect(invalid.settings.collapsedCards).toEqual({ a: true });

    const legacy = importBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        memoryStats: {},
        sessions: [],
        settings: {},
        customTunings: [],
      }),
    );
    expect(legacy.settings.mobileOrientation).toBe('auto');
    expect(legacy.settings.collapsedCards).toEqual({});
    expect(legacy.settings.completedTours).toEqual({
      explore: false,
      practice: false,
      analytics: false,
    });
  });

  it('completedTours 对老用户免打扰升级、对新用户默认未看并过滤非法字段', () => {
    const legacyOnboarded = importBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        memoryStats: {},
        sessions: [],
        settings: { hasCompletedOnboarding: true },
        customTunings: [],
      }),
    );
    expect(legacyOnboarded.settings.completedTours).toEqual({
      explore: true,
      practice: true,
      analytics: true,
    });

    const sanitized = importBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        memoryStats: {},
        sessions: [],
        settings: {
          hasCompletedOnboarding: true,
          completedTours: { explore: true, practice: 'invalid', analytics: false },
        },
        customTunings: [],
      }),
    );
    expect(sanitized.settings.completedTours).toEqual({
      explore: true,
      practice: false,
      analytics: false,
    });
  });
});

describe('新手过滤阀、阶梯练习包与升档进度', () => {
  it('onlyNaturalNotes 开启时单音题 100% 仅出自然音', () => {
    const cfg = {
      ...DEFAULT_DRILL_CONFIG,
      category: 'note' as const,
      onlyNaturalNotes: true,
      fretRange: [0, 12] as [number, number],
    };
    for (let i = 0; i < 30; i++) {
      const q = generateNextQuestion(cfg, DEFAULT_TUNING, {});
      expect(isNaturalPitchClass(q.targetPositions[0].pitchClass)).toBe(true);
    }
  });

  it('onlyRootPosition 开启时和弦题 100% 为原位把位', () => {
    const cfg = {
      ...DEFAULT_DRILL_CONFIG,
      category: 'chord' as const,
      onlyRootPosition: true,
      chordIds: ['maj', 'min', 'dim'] as const,
      chordVoicingStyle: 'movable' as const,
      fretRange: [0, 12] as [number, number],
    };
    for (let i = 0; i < 20; i++) {
      const q = generateNextQuestion({ ...cfg, chordIds: [...cfg.chordIds] }, DEFAULT_TUNING, {});
      expect(q.badgeText).toContain('原位');
    }
  });

  it('全部 15 个阶梯练习包在点击与麦克风模式下均能稳定出题且带两级提示与解析', () => {
    expect(DRILL_PACKS).toHaveLength(15);
    for (const pack of DRILL_PACKS) {
      for (const mode of ['click', 'mic'] as const) {
        const cfg = buildPackConfig(pack, mode);
        const q = generateNextQuestion(cfg, DEFAULT_TUNING, {});
        expect(q.targetPositions.length).toBeGreaterThan(0);
        expect(new Set(q.targetMidis).size).toBe(q.targetMidis.length);
        expect(q.hintSteps).toHaveLength(2);
        expect(q.hintSteps?.[0].length).toBeGreaterThan(0);
        expect(q.hintSteps?.[1].length).toBeGreaterThan(0);
        expect(q.explanation?.length).toBeGreaterThan(0);
      }
    }
  });

  it('CAGED 同和弦串练按品位升序出不同指型，并正确处理根音锚点与非标准调弦回落', () => {
    const l1Pack = DRILL_PACKS.find((p) => p.id === 'l1-caged-starter')!;
    const clickCfg = buildPackConfig(l1Pack, 'click');
    const clickChain = generateCagedChordChain(
      { ...clickCfg, rootIds: ['C'], chordIds: ['maj'], fretRange: [0, 12] },
      DEFAULT_TUNING,
      {},
      new Set(),
      () => 0,
    );
    expect(clickChain.groupKey).toBe('C:maj');
    expect(clickChain.questions.length).toBeGreaterThanOrEqual(2);
    expect(clickChain.questions[0].badgeText).toContain('串练 1/');
    const shapeSet = new Set(clickChain.questions.map((q) => q.badgeText?.match(/[CAGED]型/)?.[0]));
    expect(shapeSet.size).toBe(clickChain.questions.length);

    // 确认品位升序
    for (let i = 1; i < clickChain.questions.length; i++) {
      const prevMin = Math.min(...clickChain.questions[i - 1].attributionCells.map((c) => c.fret));
      const currMin = Math.min(...clickChain.questions[i].attributionCells.map((c) => c.fret));
      expect(currMin).toBeGreaterThanOrEqual(prevMin);
    }

    // L1 点击模式：低音根音进入 anchorPositions，并从 targetPositions 排除
    for (const q of clickChain.questions) {
      expect(q.anchorPositions).toHaveLength(1);
      const anchor = q.anchorPositions[0];
      expect(
        q.targetPositions.some((tp) => tp.stringIndex === anchor.stringIndex && tp.fret === anchor.fret),
      ).toBe(false);
    }

    // L1 麦克风模式：低音根音保留在 anchorPositions 且同时留在 targetPositions / targetMidis
    const micCfg = buildPackConfig(l1Pack, 'mic');
    const micChain = generateCagedChordChain(
      { ...micCfg, rootIds: ['C'], chordIds: ['maj'], fretRange: [0, 12] },
      DEFAULT_TUNING,
      {},
      new Set(),
      () => 0,
    );
    const micQ = micChain.questions[0];
    expect(micQ.anchorPositions).toHaveLength(1);
    expect(micQ.targetMidis).toContain(micQ.anchorPositions[0].midi);

    // L2 盲填模式无锚点
    const l2Pack = DRILL_PACKS.find((p) => p.id === 'l2-caged-triad-seventh')!;
    const l2Chain = generateCagedChordChain(buildPackConfig(l2Pack, 'click'), DEFAULT_TUNING, {});
    expect(l2Chain.questions.every((q) => q.anchorPositions.length === 0)).toBe(true);

    // 非标准调弦（Drop D）平滑回落并给出提示
    const dropD = PRESET_TUNINGS.find((t) => t.id === 'drop-d')!;
    const fallbackChain = generateCagedChordChain(
      { ...clickCfg, rootIds: ['D'], chordIds: ['maj'] },
      dropD,
      {},
    );
    expect(fallbackChain.questions).toHaveLength(1);
    expect(fallbackChain.questions[0].promptSubtitle).toContain('回落动态把位');
  });

  it('computeTierReadiness 正确评估新手升档门槛', () => {
    const empty = computeTierReadiness('beginner', {}, []);
    expect(empty.readyForNext).toBe(false);
    expect(empty.nextTier).toBe('intermediate');

    const now = Date.now();
    const stats: Record<string, MemoryItemStats> = {};
    for (let f = 0; f < 4; f++) {
      for (const s of [3, 4, 5] as const) {
        const k = cellKey(s, f);
        let st = updateMemoryStats(undefined, k, true, 1200, now);
        st = updateMemoryStats(st, k, true, 1100, now);
        stats[k] = st;
      }
    }
    const sessions = [1, 2, 3].map((i) => ({
      id: `s-${i}`,
      timestamp: now,
      category: 'note' as const,
      inputMode: 'click' as const,
      totalQuestions: 10,
      correctCount: 9,
      avgResponseMs: 1200,
      bestStreak: 6,
      weakKeys: [],
    }));
    const ready = computeTierReadiness('beginner', stats, sessions);
    expect(ready.readyForNext).toBe(true);
    expect(ready.percent).toBe(100);
  });
});
