import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Zap,
  MousePointerClick,
  Mic,
  Play,
  SkipForward,
  RotateCcw,
  SlidersHorizontal,
  CheckCircle2,
  XCircle,
  Trophy,
  BarChart3,
  BookOpen,
  Volume2,
  ArrowUpRight,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { FretboardSVG, type FretboardMarker } from '../components/fretboard/FretboardSVG';
import { RotatedFretboardModal } from '../components/fretboard/RotatedFretboardModal';
import { CardCollapseButton, useCardCollapsed } from '../components/ui/CollapsibleCard';
import { NavIndicatorGroup } from '../components/ui/NavIndicatorGroup';
import { TheoryGuideCard } from '../components/theory/TheoryGuideCard';
import { applyMobileOrientation } from '../core/ui/orientation';
import {
  CANONICAL_12_ROOTS,
  formatMidiNoteName,
  getRootSpecById,
  makePositionKey,
} from '../core/music/notes';
import { isStandardTuning } from '../core/music/openChords';
import { getChordsForTier, getProficiencyMeta, getScalesForTier } from '../core/music/proficiency';
import { INTERVAL_INFO } from '../core/music/intervals';
import type { CagedShapeName, FretPosition, StringIndex } from '../core/music/types';
import { playArpeggio, playFeedbackTone, playPluckedNote } from '../core/audio/karplusStrong';
import type { StabilizedNoteEvent } from '../core/audio/yinPitch';
import { buildPackConfig, computeTierReadiness, getPacksForTier } from '../core/training/curriculum';
import {
  buildSmartFocusConfig,
  generateCagedChordChain,
  generateNextQuestion,
} from '../core/training/generator';
import { buildFretboardHeatmap, summarizeWeakCells } from '../core/training/heatmap';
import type {
  DrillCategory,
  DrillQuestion,
  MobileOrientationMode,
  NoteSubMode,
  ScaleSubMode,
} from '../core/training/types';
import { useAppStore } from '../store/useAppStore';

interface PracticeViewProps {
  /** 注册来自 App 层 MicPitchMonitor 的稳定音符事件监听 */
  registerMicListener: (cb: ((ev: StabilizedNoteEvent) => void) | null) => void;
  ensureMicStarted: () => Promise<void>;
}

type SessionPhase = 'setup' | 'active' | 'summary';
type SetupTab = 'packs' | 'custom';

export function PracticeView({ registerMicListener, ensureMicStarted }: PracticeViewProps) {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setOrientationHint = useAppStore((s) => s.setOrientationHint);
  const setProficiencyLevel = useAppStore((s) => s.setProficiencyLevel);
  const drillConfig = useAppStore((s) => s.drillConfig);
  const updateDrillConfig = useAppStore((s) => s.updateDrillConfig);
  const memoryStats = useAppStore((s) => s.memoryStats);
  const sessions = useAppStore((s) => s.sessions);
  const recordAttempt = useAppStore((s) => s.recordAttempt);
  const addSessionSummary = useAppStore((s) => s.addSessionSummary);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const liveMic = useAppStore((s) => s.liveMic);
  const getCurrentTuning = useAppStore((s) => s.getCurrentTuning);

  const tuning = getCurrentTuning();
  const tier = settings.proficiencyLevel;
  const tierMeta = getProficiencyMeta(tier);
  const tierPacks = useMemo(() => getPacksForTier(tier), [tier]);
  const tierChords = useMemo(() => getChordsForTier(tier), [tier]);
  const tierScales = useMemo(() => getScalesForTier(tier), [tier]);
  const readiness = useMemo(
    () => computeTierReadiness(tier, memoryStats, sessions),
    [tier, memoryStats, sessions],
  );

  const [phase, setPhase] = useState<SessionPhase>('setup');
  const setPracticePhase = useAppStore((s) => s.setPracticePhase);

  useEffect(() => {
    setPracticePhase(phase);
    return () => setPracticePhase('setup');
  }, [phase, setPracticePhase]);
  const [setupTab, setSetupTab] = useState<SetupTab>('packs');
  const [activeConfig, setActiveConfig] = useState(drillConfig);
  const [question, setQuestion] = useState<DrillQuestion | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [hitCellKeys, setHitCellKeys] = useState<Set<string>>(new Set());
  const [hitMidis, setHitMidis] = useState<Set<number>>(new Set());
  const [errorCellKey, setErrorCellKey] = useState<string | null>(null);
  const [feedbackState, setFeedbackState] = useState<'idle' | 'correct' | 'wrong' | 'revealed'>('idle');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [showInlineTheory, setShowInlineTheory] = useState(false);
  const [correctDwell, setCorrectDwell] = useState<'1s' | '2.5s' | '4s' | 'manual'>('2.5s');
  const [rotatedOpen, setRotatedOpen] = useState(false);

  const readinessCard = useCardCollapsed('practice-readiness', false, true);
  const packsCard = useCardCollapsed('practice-packs', false, true);
  const smartFocusCard = useCardCollapsed('practice-smart-focus', false, true);
  const customCard = useCardCollapsed('practice-custom', false, true);
  const toolbarCard = useCardCollapsed('practice-toolbar', false, true);
  const hudCard = useCardCollapsed('practice-hud', false, true);
  const keyboardCard = useCardCollapsed('practice-keyboard', false, false);

  const handleChangeOrientation = useCallback(
    async (mode: MobileOrientationMode) => {
      updateSettings({ mobileOrientation: mode });
      const res = await applyMobileOrientation(mode);
      setOrientationHint(res.notice ?? null);
    },
    [setOrientationHint, updateSettings],
  );

  useEffect(() => {
    if (phase !== 'active') setRotatedOpen(false);
  }, [phase]);

  const [correctCount, setCorrectCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [totalResponseMs, setTotalResponseMs] = useState(0);
  const [sessionWeakKeys, setSessionWeakKeys] = useState<Set<string>>(new Set());
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const questionStartRef = useRef<number>(Date.now());
  const recentIdsRef = useRef<Set<string>>(new Set());
  const questionQueueRef = useRef<DrillQuestion[]>([]);
  const recentGroupKeysRef = useRef<Set<string>>(new Set());
  const advanceTimerRef = useRef<number | null>(null);

  const weakSummary = useMemo(() => {
    const hm = buildFretboardHeatmap(memoryStats, settings.fretCount);
    return summarizeWeakCells(hm, 6);
  }, [memoryStats, settings.fretCount]);

  const clearAdvanceTimer = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  const getCorrectAdvanceDelayMs = (
    q: DrillQuestion,
    dwell: '1s' | '2.5s' | '4s' | 'manual',
  ): number | null => {
    if (dwell === 'manual') return null;
    const base = dwell === '1s' ? 1000 : dwell === '4s' ? 4000 : 2500;
    if (q.targetMidis.length > 1) {
      const buffer = dwell === '1s' ? 600 : dwell === '4s' ? 2400 : 1600;
      return Math.max(base, q.targetMidis.length * 140 + buffer);
    }
    return base;
  };

  const handleChangeCorrectDwell = (next: '1s' | '2.5s' | '4s' | 'manual') => {
    setCorrectDwell(next);
    if (next === 'manual' && feedbackState === 'correct') {
      clearAdvanceTimer();
    }
  };

  const loadNextQuestion = useCallback(
    (cfg: typeof activeConfig, nextIdx: number) => {
      clearAdvanceTimer();
      const isCagedChain =
        cfg.category === 'chord' &&
        cfg.chordVoicingStyle === 'caged' &&
        (cfg.cagedOrderMode ?? 'chain') === 'chain';

      let nextQ: DrillQuestion | undefined;
      if (isCagedChain) {
        if (questionQueueRef.current.length === 0) {
          const chain = generateCagedChordChain(
            cfg,
            tuning,
            useAppStore.getState().memoryStats,
            recentGroupKeysRef.current,
          );
          recentGroupKeysRef.current.add(chain.groupKey);
          if (recentGroupKeysRef.current.size > 6) {
            const firstKey = recentGroupKeysRef.current.values().next().value;
            if (firstKey) recentGroupKeysRef.current.delete(firstKey);
          }
          questionQueueRef.current.push(...chain.questions);
        }
        nextQ = questionQueueRef.current.shift();
      }

      if (!nextQ) {
        nextQ = generateNextQuestion(
          cfg,
          tuning,
          useAppStore.getState().memoryStats,
          recentIdsRef.current,
        );
      }

      recentIdsRef.current.add(nextQ.id);
      if (recentIdsRef.current.size > 12) {
        const first = recentIdsRef.current.values().next().value;
        if (first) recentIdsRef.current.delete(first);
      }
      setQuestion(nextQ);
      setQuestionIndex(nextIdx);
      setHitCellKeys(new Set());
      setHitMidis(new Set());
      setErrorCellKey(null);
      setFeedbackState('idle');
      setHintLevel(0);
      setShowInlineTheory(false);
      setRemainingSec(cfg.timeLimitSec);
      questionStartRef.current = Date.now();
    },
    [tuning],
  );

  const finishSession = useCallback(
    (
      finalCorrect: number,
      finalTotal: number,
      finalMs: number,
      finalBestStreak: number,
      weakSet: Set<string>,
      cfg: typeof activeConfig,
    ) => {
      clearAdvanceTimer();
      setPhase('summary');
      registerMicListener(null);
      if (finalTotal > 0) {
        addSessionSummary({
          id: `sess-${Date.now()}`,
          timestamp: Date.now(),
          category: cfg.category,
          inputMode: cfg.inputMode,
          totalQuestions: finalTotal,
          correctCount: finalCorrect,
          avgResponseMs: Math.round(finalMs / finalTotal),
          bestStreak: finalBestStreak,
          weakKeys: Array.from(weakSet),
        });
      }
    },
    [addSessionSummary, registerMicListener],
  );

  const startSession = async (cfg: typeof activeConfig) => {
    setActiveConfig(cfg);
    recentIdsRef.current = new Set();
    questionQueueRef.current = [];
    recentGroupKeysRef.current = new Set();
    setCorrectCount(0);
    setTotalAnswered(0);
    setCurrentStreak(0);
    setBestStreak(0);
    setTotalResponseMs(0);
    setSessionWeakKeys(new Set());
    setPhase('active');
    if (cfg.inputMode === 'mic') {
      await ensureMicStarted();
    }
    loadNextQuestion(cfg, 1);
  };

  const handleQuestionResolved = useCallback(
    (isCorrect: boolean, currentQ: DrillQuestion, isReveal = false) => {
      const elapsed = Math.max(120, Date.now() - questionStartRef.current);
      recordAttempt(currentQ.memoryKeys, isCorrect, elapsed);

      if (activeConfig.playSoundOnAnswer) {
        if (isCorrect) {
          void playFeedbackTone('correct');
          if (currentQ.targetMidis.length === 1) {
            void playPluckedNote(currentQ.targetMidis[0], { velocity: 0.55 });
          } else if (currentQ.targetMidis.length > 1) {
            playArpeggio(currentQ.targetMidis, 110, 0.48);
          }
        } else {
          void playFeedbackTone('wrong');
        }
      }

      const nextTotal = totalAnswered + 1;
      const nextCorrect = correctCount + (isCorrect ? 1 : 0);
      const nextMs = totalResponseMs + elapsed;
      const nextStreak = isCorrect ? currentStreak + 1 : 0;
      const nextBest = Math.max(bestStreak, nextStreak);
      const nextWeak = new Set(sessionWeakKeys);
      if (!isCorrect) {
        for (const k of currentQ.memoryKeys) nextWeak.add(k);
      }

      setTotalAnswered(nextTotal);
      setCorrectCount(nextCorrect);
      setTotalResponseMs(nextMs);
      setCurrentStreak(nextStreak);
      setBestStreak(nextBest);
      setSessionWeakKeys(nextWeak);
      setFeedbackState(isReveal ? 'revealed' : isCorrect ? 'correct' : 'wrong');

      const correctDelay = isCorrect ? getCorrectAdvanceDelayMs(currentQ, correctDwell) : null;
      const shouldPauseForReview =
        (!isCorrect && tier !== 'advanced') || (isCorrect && correctDelay === null);
      if (!shouldPauseForReview) {
        advanceTimerRef.current = window.setTimeout(() => {
          if (activeConfig.questionCount > 0 && nextTotal >= activeConfig.questionCount) {
            finishSession(nextCorrect, nextTotal, nextMs, nextBest, nextWeak, activeConfig);
          } else {
            loadNextQuestion(activeConfig, questionIndex + 1);
          }
        }, isReveal ? 1100 : isCorrect ? (correctDelay ?? 720) : 1100);
      }
    },
    [
      activeConfig,
      bestStreak,
      correctCount,
      currentStreak,
      finishSession,
      loadNextQuestion,
      correctDwell,
      questionIndex,
      recordAttempt,
      sessionWeakKeys,
      tier,
      totalAnswered,
      totalResponseMs,
    ],
  );

  const handleManualAdvance = useCallback(() => {
    clearAdvanceTimer();
    if (activeConfig.questionCount > 0 && totalAnswered >= activeConfig.questionCount) {
      finishSession(correctCount, totalAnswered, totalResponseMs, bestStreak, sessionWeakKeys, activeConfig);
    } else {
      loadNextQuestion(activeConfig, questionIndex + 1);
    }
  }, [
    activeConfig,
    bestStreak,
    correctCount,
    finishSession,
    loadNextQuestion,
    questionIndex,
    sessionWeakKeys,
    totalAnswered,
    totalResponseMs,
  ]);

  const handleReplayAnswer = useCallback(() => {
    if (!question || question.targetMidis.length === 0) return;
    if (question.targetMidis.length === 1) {
      void playPluckedNote(question.targetMidis[0], { velocity: 0.6 });
    } else {
      playArpeggio(question.targetMidis, 130, 0.52);
    }
  }, [question]);

  useEffect(() => {
    if (
      phase !== 'active' ||
      (feedbackState !== 'wrong' && feedbackState !== 'revealed' && feedbackState !== 'correct')
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleManualAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, feedbackState, handleManualAdvance]);

  useEffect(() => {
    if (phase !== 'active' || !question || activeConfig.timeLimitSec <= 0 || feedbackState !== 'idle') return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          handleQuestionResolved(false, question, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, question, activeConfig.timeLimitSec, feedbackState, handleQuestionResolved]);

  useEffect(() => {
    if (phase !== 'active' || !question || question.inputMode !== 'mic' || feedbackState !== 'idle') {
      registerMicListener(null);
      return;
    }

    registerMicListener((ev: StabilizedNoteEvent) => {
      const targetMidis = question.targetMidis;
      if (targetMidis.includes(ev.midi) && !hitMidis.has(ev.midi)) {
        const nextHit = new Set(hitMidis);
        nextHit.add(ev.midi);
        setHitMidis(nextHit);

        const nextCells = new Set(hitCellKeys);
        for (const tp of question.targetPositions) {
          if (tp.midi === ev.midi) nextCells.add(makePositionKey(tp.stringIndex, tp.fret));
        }
        setHitCellKeys(nextCells);

        if (nextHit.size >= targetMidis.length) {
          handleQuestionResolved(true, question, false);
        } else {
          void playFeedbackTone('correct');
        }
      }
    });

    return () => registerMicListener(null);
  }, [phase, question, feedbackState, hitMidis, hitCellKeys, handleQuestionResolved, registerMicListener]);

  useEffect(() => {
    return () => {
      clearAdvanceTimer();
      registerMicListener(null);
    };
  }, [registerMicListener]);

  const handleCellClick = (pos: FretPosition) => {
    if (phase !== 'active' || !question || feedbackState !== 'idle') return;
    if (question.inputMode === 'mic' || question.subMode === 'name-note') {
      void playPluckedNote(pos.midi);
      return;
    }

    const clickedKey = makePositionKey(pos.stringIndex, pos.fret);
    const isAnchor = question.anchorPositions.some(
      (ap) => makePositionKey(ap.stringIndex, ap.fret) === clickedKey,
    );
    if (isAnchor) {
      void playPluckedNote(pos.midi, { velocity: 0.5 });
      return;
    }

    const targetKeys = new Set(question.targetPositions.map((p) => makePositionKey(p.stringIndex, p.fret)));

    if (targetKeys.has(clickedKey)) {
      void playPluckedNote(pos.midi, { velocity: 0.55 });
      const nextHits = new Set(hitCellKeys);
      nextHits.add(clickedKey);
      setHitCellKeys(nextHits);
      setErrorCellKey(null);

      if (nextHits.size >= targetKeys.size) {
        handleQuestionResolved(true, question, false);
      }
    } else {
      void playPluckedNote(pos.midi, { velocity: 0.35 });
      setErrorCellKey(clickedKey);
      window.setTimeout(() => setErrorCellKey(null), 380);
      if (targetKeys.size === 1) {
        handleQuestionResolved(false, question, false);
      } else {
        recordAttempt([clickedKey, ...question.memoryKeys], false, Date.now() - questionStartRef.current);
      }
    }
  };

  const handlePitchClassGuess = (pc: number) => {
    if (phase !== 'active' || !question || feedbackState !== 'idle') return;
    handleQuestionResolved(pc === question.expectedPitchClass, question, false);
  };

  const markers = useMemo<FretboardMarker[]>(() => {
    if (!question) return [];
    const list: FretboardMarker[] = [];

    for (const ap of question.anchorPositions) {
      const anchorKey = makePositionKey(ap.stringIndex, ap.fret);
      if (hitCellKeys.has(anchorKey)) continue;
      const showUnknown = question.subMode === 'name-note' && feedbackState === 'idle';
      list.push({
        stringIndex: ap.stringIndex,
        fret: ap.fret,
        label: showUnknown ? '?' : formatMidiNoteName(ap.midi, question.preferFlat).replace(/\d+$/, ''),
        fillColor: showUnknown ? '#0891b2' : '#e56b26',
        pulse: true,
        sizeScale: 1.12,
      });
    }

    for (const tp of question.targetPositions) {
      const key = makePositionKey(tp.stringIndex, tp.fret);
      const isHit = hitCellKeys.has(key);
      const showAnswer =
        feedbackState === 'revealed' || feedbackState === 'wrong' || feedbackState === 'correct';

      if (isHit) {
        list.push({
          stringIndex: tp.stringIndex,
          fret: tp.fret,
          label: formatMidiNoteName(tp.midi, question.preferFlat).replace(/\d+$/, ''),
          fillColor: '#059669',
          ringColor: '#a7f3d0',
          sizeScale: 1.1,
        });
      } else if (showAnswer && question.subMode !== 'name-note') {
        list.push({
          stringIndex: tp.stringIndex,
          fret: tp.fret,
          label: formatMidiNoteName(tp.midi, question.preferFlat).replace(/\d+$/, ''),
          fillColor: '#d97706',
          ringColor: '#fde68a',
          sizeScale: 1.08,
        });
      }
    }

    return list;
  }, [question, hitCellKeys, feedbackState]);

  const toggleString = (s: StringIndex) => {
    const exists = drillConfig.strings.includes(s);
    if (exists && drillConfig.strings.length === 1) return;
    const next = exists
      ? drillConfig.strings.filter((x) => x !== s)
      : ([...drillConfig.strings, s].sort((a, b) => a - b) as StringIndex[]);
    updateDrillConfig({ strings: next });
  };

  const toggleRoot = (id: string) => {
    const exists = drillConfig.rootIds.includes(id);
    if (exists && drillConfig.rootIds.length === 1) return;
    const next = exists ? drillConfig.rootIds.filter((x) => x !== id) : [...drillConfig.rootIds, id];
    updateDrillConfig({ rootIds: next });
  };

  // === 配置阶段 ===
  if (phase === 'setup') {
    const accuracy =
      weakSummary.length > 0
        ? `${weakSummary.length} 个薄弱品格待攻克`
        : '尚未积累薄弱记录，将从当前档位基准开始';

    return (
      <div className="space-y-3.5 sm:space-y-5">
        {/* 档位进度条卡片 */}
        <section
          data-tour="practice-readiness"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-sm sm:px-5 sm:py-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${tierMeta.badgeClass}`}>
                {tierMeta.label}
              </span>
              {readinessCard.collapsed ? (
                <span className="text-sm font-semibold tabular-nums text-[var(--text-secondary)]">
                  升档进度 {readiness.percent}%
                </span>
              ) : (
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {readiness.summary}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {readiness.readyForNext && readiness.nextTier && (
                <button
                  type="button"
                  onClick={() => setProficiencyLevel(readiness.nextTier!, true)}
                  className="ff-btn-cta ff-btn-cta-accent ff-tone-accent inline-flex items-center gap-1 px-4 py-1.5 text-sm font-bold"
                >
                  升至 {getProficiencyMeta(readiness.nextTier).shortLabel}档{' '}
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              )}
              <CardCollapseButton
                collapsed={readinessCard.collapsed}
                onToggle={readinessCard.toggle}
              />
            </div>
          </div>
          {!readinessCard.collapsed && (
            <div className="mt-3 flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="h-2 min-w-[100px] flex-1 overflow-hidden rounded-full bg-[var(--bg-inset)] ring-1 ring-[var(--border-subtle)] sm:min-w-[160px]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${readiness.percent}%`,
                    background: 'linear-gradient(90deg, #059669, #d97736)',
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-4 text-[13px] font-medium tabular-nums text-[var(--text-secondary)]">
                {readiness.milestones.map((m) => (
                  <span key={m.label} style={m.done ? { color: 'var(--tone-emerald-text)' } : undefined}>
                    {m.done ? '✓ ' : '○ '}
                    {m.label}：{m.current}/{m.target}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 二级子页签 + 作答方式快切 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div data-tour="practice-setup-tabs">
          <NavIndicatorGroup<SetupTab>
            ariaLabel="训练配置模式"
            value={setupTab}
            onChange={(id) => setSetupTab(id)}
            className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
            items={[
              {
                id: 'packs',
                content: (
                  <>
                    <Layers className="h-4 w-4" /> 精选阶梯与专攻
                  </>
                ),
              },
              {
                id: 'custom',
                content: (
                  <>
                    <SlidersHorizontal className="h-4 w-4" /> 自由定制参数
                  </>
                ),
              },
            ]}
            itemClassName={(isActive) =>
              `inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold transition ${
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`
            }
          />
          </div>

          <div data-tour="practice-input-mode">
          <NavIndicatorGroup<'click' | 'mic'>
            ariaLabel="作答方式"
            value={drillConfig.inputMode}
            onChange={(id) => updateDrillConfig({ inputMode: id })}
            className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-sm"
            items={[
              {
                id: 'click',
                content: (
                  <>
                    <MousePointerClick className="h-4 w-4" /> 无琴点击
                  </>
                ),
              },
              {
                id: 'mic',
                content: (
                  <>
                    <Mic className="h-4 w-4" /> 持琴麦克风
                  </>
                ),
              },
            ]}
            itemClassName={(isActive, item) =>
              item.id === 'mic'
                ? 'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition'
                : `inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${
                    isActive
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`
            }
            itemStyle={(isActive, item) => {
              if (item.id !== 'mic') return undefined;
              return isActive
                ? {
                    backgroundColor: 'var(--tone-emerald-bg)',
                    color: 'var(--tone-emerald-text)',
                    border: '1px solid var(--tone-emerald-border)',
                  }
                : { color: 'var(--text-muted)' };
            }}
          />
          </div>
        </div>

        {/* 子页签 1：精选阶梯练习包 + 智能 SRS 薄弱专攻 */}
        {setupTab === 'packs' && (
          <div className="space-y-4 sm:space-y-5">
            <section
              data-tour="practice-packs"
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-sm sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  阶梯练习包（{tierPacks.length}）
                </h2>
                <CardCollapseButton collapsed={packsCard.collapsed} onToggle={packsCard.toggle} />
              </div>

              {!packsCard.collapsed && (
                <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2 sm:gap-4">
                  {tierPacks.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() =>
                        void startSession(buildPackConfig(pack, drillConfig.inputMode, drillConfig))
                      }
                      className="ff-btn-card flex flex-col items-start rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-left hover:border-[var(--accent-primary)] hover:bg-[var(--bg-elevated)] sm:p-5"
                    >
                      <span
                        className="rounded-lg px-2.5 py-0.5 text-[13px] font-bold"
                        style={{
                          backgroundColor: 'var(--tone-cyan-bg)',
                          color: 'var(--tone-cyan-text)',
                          border: '1px solid var(--tone-cyan-border)',
                        }}
                      >
                        {pack.badge}
                      </span>
                      <div className="mt-3 text-[17px] font-bold text-[var(--text-primary)]">
                        {pack.title}
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {pack.subtitle}
                      </p>
                      <span
                        className="mt-4 inline-flex items-center gap-1 text-sm font-bold"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        立即开练 <ChevronRight className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section
              data-tour="practice-smart-focus"
              className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4 shadow-sm sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5">
                  <div
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-bold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    <Zap className="h-4 w-4" /> 智能 SRS 薄弱专攻
                  </div>
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">
                    一键直击你的指板盲区
                  </h2>
                </div>
                <CardCollapseButton
                  collapsed={smartFocusCard.collapsed}
                  onToggle={smartFocusCard.toggle}
                />
              </div>
              {!smartFocusCard.collapsed && (
                <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {accuracy} · 自动综合错误率、反应耗时与遗忘周期动态加权抽题
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void startSession(buildSmartFocusConfig(memoryStats, drillConfig, 'click', tier))
                      }
                      className="ff-btn-cta ff-btn-cta-accent ff-tone-accent inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold shadow-sm"
                    >
                      <MousePointerClick className="h-4 w-4" /> 无琴刷题专攻
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void startSession(buildSmartFocusConfig(memoryStats, drillConfig, 'mic', tier))
                      }
                      className="ff-btn-cta ff-tone-emerald inline-flex items-center gap-1.5 border px-5 py-2.5 text-sm font-bold hover:opacity-95"
                      style={{
                        backgroundColor: 'var(--tone-emerald-bg)',
                        borderColor: 'var(--tone-emerald-border)',
                        color: 'var(--tone-emerald-text)',
                      }}
                    >
                      <Mic className="h-4 w-4" /> 持琴跟练专攻
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* 子页签 2：自由定制参数 */}
        {setupTab === 'custom' && (
          <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)]">自由定制训练参数</h2>
              <div className="flex items-center gap-2">
                {customCard.collapsed && (
                  <button
                    type="button"
                    onClick={() => void startSession(drillConfig)}
                    className="ff-btn-cta ff-btn-cta-accent ff-tone-accent inline-flex items-center gap-1 px-3.5 py-1 text-xs font-bold"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> 开始训练
                  </button>
                )}
                <CardCollapseButton collapsed={customCard.collapsed} onToggle={customCard.toggle} />
              </div>
            </div>
            {!customCard.collapsed && (
            <div className="space-y-5">
            {/* 核心题型 */}
            <div>
              <label className="mb-2 block text-sm font-semibold text-[var(--text-secondary)]">核心题型</label>
              <NavIndicatorGroup<DrillCategory>
                ariaLabel="核心题型"
                value={drillConfig.category}
                onChange={(id) => updateDrillConfig({ category: id })}
                className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1.5 sm:grid-cols-4"
                items={[
                  { id: 'note', content: '单音定位 / 认音' },
                  { id: 'interval', content: '音程推算' },
                  { id: 'chord', content: '和弦构成' },
                  { id: 'scale', content: '音阶 / 调式' },
                ]}
                itemClassName={(isActive) =>
                  `rounded-xl border py-2.5 text-sm font-bold transition ${
                    isActive
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)] shadow-sm'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`
                }
              />
            </div>

            {/* 题型子选项 */}
            {drillConfig.category === 'note' && (
              <div className="flex flex-wrap items-center gap-3">
                {drillConfig.inputMode === 'click' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-secondary)]">单音子模式：</span>
                    <NavIndicatorGroup<NoteSubMode>
                      ariaLabel="单音子模式"
                      value={drillConfig.noteSubMode}
                      onChange={(id) => updateDrillConfig({ noteSubMode: id })}
                      className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
                      items={[
                        { id: 'find-fret', content: '按音找位' },
                        { id: 'name-note', content: '看位认音名' },
                      ]}
                      itemClassName={(isActive) =>
                        `rounded-lg px-3 py-1 text-sm font-semibold transition ${
                          isActive
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`
                      }
                    />
                  </div>
                )}
                <label
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-1.5 text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--tone-emerald-bg)',
                    borderColor: 'var(--tone-emerald-border)',
                    color: 'var(--tone-emerald-text)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(drillConfig.onlyNaturalNotes)}
                    onChange={(e) => updateDrillConfig({ onlyNaturalNotes: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  仅自然音（屏蔽 # / b 升降号）
                </label>
              </div>
            )}

            {drillConfig.category === 'interval' && (
              <div className="space-y-3">
                <label
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--tone-amber-bg)',
                    borderColor: 'var(--tone-amber-border)',
                    color: 'var(--tone-amber-text)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={drillConfig.focusBStringShift}
                    onChange={(e) => updateDrillConfig({ focusBStringShift: e.target.checked })}
                    className="h-4 w-4 accent-amber-600"
                  />
                  仅出跨越 3 弦–2 弦（B 弦 +1 品偏移）的音程题
                </label>
                <div className="flex flex-wrap gap-2">
                  {INTERVAL_INFO.slice(1).map((iv) => {
                    const active = drillConfig.intervalSemitones.includes(iv.semitones);
                    return (
                      <button
                        key={iv.semitones}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? drillConfig.intervalSemitones.filter((x) => x !== iv.semitones)
                            : [...drillConfig.intervalSemitones, iv.semitones];
                          if (next.length > 0) updateDrillConfig({ intervalSemitones: next });
                        }}
                        className={`ff-btn-chip rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                          active ? 'ff-tone-cyan' : 'ff-tone-neutral'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--tone-cyan-bg)',
                                borderColor: 'var(--tone-cyan-border)',
                                color: 'var(--tone-cyan-text)',
                              }
                            : {
                                backgroundColor: 'var(--bg-inset)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-muted)',
                              }
                        }
                      >
                        {iv.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {drillConfig.category === 'chord' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  {drillConfig.chordVoicingStyle !== 'caged' && (
                    <label
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-1.5 text-sm font-semibold"
                      style={{
                        backgroundColor: 'var(--tone-emerald-bg)',
                        borderColor: 'var(--tone-emerald-border)',
                        color: 'var(--tone-emerald-text)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(drillConfig.onlyRootPosition)}
                        onChange={(e) => updateDrillConfig({ onlyRootPosition: e.target.checked })}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      仅原位把位（屏蔽第一/二转位）
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <span className="font-semibold">把位偏好</span>
                    <select
                      value={drillConfig.chordVoicingStyle ?? 'all'}
                      onChange={(e) => {
                        const nextStyle = e.target.value as 'all' | 'open' | 'movable' | 'caged';
                        if (nextStyle === 'caged') {
                          const supportedCaged = new Set(['maj', 'min', '7', 'maj7', 'm7']);
                          const hasSupported = drillConfig.chordIds.some((id) =>
                            supportedCaged.has(id),
                          );
                          updateDrillConfig({
                            chordVoicingStyle: 'caged',
                            onlyRootPosition: true,
                            cagedShapes: drillConfig.cagedShapes ?? ['C', 'A', 'G', 'E', 'D'],
                            cagedPracticalOnly: drillConfig.cagedPracticalOnly ?? true,
                            cagedOrderMode: drillConfig.cagedOrderMode ?? 'chain',
                            cagedShowRootAnchor:
                              drillConfig.cagedShowRootAnchor ?? tier === 'beginner',
                            chordIds: hasSupported ? drillConfig.chordIds : ['maj', 'min'],
                            fretRange:
                              drillConfig.fretRange[1] < 12
                                ? [drillConfig.fretRange[0], 12]
                                : drillConfig.fretRange,
                          });
                        } else {
                          updateDrillConfig({ chordVoicingStyle: nextStyle });
                        }
                      }}
                      className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-sm text-[var(--text-primary)] outline-none"
                    >
                      <option value="all">全部（含开放）</option>
                      <option value="open">优先开放指法</option>
                      <option value="movable">仅可移动三/四弦把位</option>
                      <option value="caged">CAGED 同和弦多指型</option>
                    </select>
                  </label>
                </div>

                {drillConfig.chordVoicingStyle === 'caged' && (
                  <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5">
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-[var(--text-secondary)]">
                          包含指型：
                        </span>
                        {(['C', 'A', 'G', 'E', 'D'] as CagedShapeName[]).map((shape) => {
                          const currentShapes = drillConfig.cagedShapes ?? ['C', 'A', 'G', 'E', 'D'];
                          const active = currentShapes.includes(shape);
                          return (
                            <button
                              key={shape}
                              type="button"
                              onClick={() => {
                                const next = active
                                  ? currentShapes.filter((s) => s !== shape)
                                  : [...currentShapes, shape];
                                if (next.length > 0) updateDrillConfig({ cagedShapes: next });
                              }}
                              className={`ff-btn-chip rounded-lg border px-2.5 py-1 text-sm font-bold ${
                                active ? 'ff-tone-cyan' : 'ff-tone-neutral'
                              }`}
                              style={
                                active
                                  ? {
                                      backgroundColor: 'var(--tone-cyan-bg)',
                                      borderColor: 'var(--tone-cyan-border)',
                                      color: 'var(--tone-cyan-text)',
                                    }
                                  : {
                                      backgroundColor: 'var(--bg-surface)',
                                      borderColor: 'var(--border-subtle)',
                                      color: 'var(--text-muted)',
                                    }
                              }
                            >
                              {shape}型
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-[var(--text-secondary)]">
                          出题节奏：
                        </span>
                        <NavIndicatorGroup<'chain' | 'random'>
                          ariaLabel="CAGED 出题节奏"
                          value={drillConfig.cagedOrderMode ?? 'chain'}
                          onChange={(id) => updateDrillConfig({ cagedOrderMode: id })}
                          className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
                          items={[
                            { id: 'chain', content: '同和弦串练' },
                            { id: 'random', content: '随机混抽' },
                          ]}
                          itemClassName={() => 'rounded-lg px-3 py-1 text-sm font-semibold transition'}
                          itemStyle={(active) =>
                            active
                              ? {
                                  backgroundColor: 'var(--tone-emerald-bg)',
                                  border: '1px solid var(--tone-emerald-border)',
                                  color: 'var(--tone-emerald-text)',
                                }
                              : {
                                  color: 'var(--text-muted)',
                                }
                          }
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-secondary)]">
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={drillConfig.cagedPracticalOnly ?? true}
                          onChange={(e) =>
                            updateDrillConfig({ cagedPracticalOnly: e.target.checked })
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                        仅实用顺手把位（高把位改用 4 弦精简把位）
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={Boolean(drillConfig.cagedShowRootAnchor)}
                          onChange={(e) =>
                            updateDrillConfig({ cagedShowRootAnchor: e.target.checked })
                          }
                          className="h-4 w-4 accent-cyan-600"
                        />
                        预亮低音根音锚点
                      </label>
                    </div>

                    <p className="text-xs text-[var(--text-muted)]">
                      CAGED 模板覆盖大三 / 小三 / 属七 / 大七 / 小七，其余和弦自动回落至动态把位。
                    </p>

                    {!isStandardTuning(tuning) && (
                      <div
                        className="rounded-lg border px-3 py-2 text-xs font-medium"
                        style={{
                          backgroundColor: 'var(--tone-amber-bg)',
                          borderColor: 'var(--tone-amber-border)',
                          color: 'var(--tone-amber-text)',
                        }}
                      >
                        当前为非标准调弦（{tuning.name}），CAGED 固定指型仅适用于标准 E-A-D-G-B-E 调弦，练习时将自动回落为动态把位。
                      </div>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-secondary)]">包含和弦：</span>
                  {tierChords.map((c) => {
                    const active = drillConfig.chordIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? drillConfig.chordIds.filter((x) => x !== c.id)
                            : [...drillConfig.chordIds, c.id];
                          if (next.length > 0) updateDrillConfig({ chordIds: next });
                        }}
                        className={`ff-btn-chip rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                          active ? 'ff-tone-emerald' : 'ff-tone-neutral'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--tone-emerald-bg)',
                                borderColor: 'var(--tone-emerald-border)',
                                color: 'var(--tone-emerald-text)',
                              }
                            : {
                                backgroundColor: 'var(--bg-inset)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-muted)',
                              }
                        }
                      >
                        {c.symbol || 'maj'} · {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {drillConfig.category === 'scale' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-secondary)]">音阶子模式：</span>
                  <NavIndicatorGroup<ScaleSubMode>
                    ariaLabel="音阶子模式"
                    value={drillConfig.scaleSubMode}
                    onChange={(id) => updateDrillConfig({ scaleSubMode: id })}
                    className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
                    items={[
                      { id: 'characteristic', content: '调式特征音狙击' },
                      { id: 'fill-box', content: 'CAGED 把位盲填' },
                    ]}
                    itemClassName={() => 'rounded-lg px-3 py-1 text-sm font-semibold transition'}
                    itemStyle={(active) =>
                      active
                        ? {
                            backgroundColor: 'var(--tone-amber-bg)',
                            border: '1px solid var(--tone-amber-border)',
                            color: 'var(--tone-amber-text)',
                          }
                        : {
                            color: 'var(--text-secondary)',
                          }
                    }
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {tierScales.map((s) => {
                    const active = drillConfig.scaleIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? drillConfig.scaleIds.filter((x) => x !== s.id)
                            : [...drillConfig.scaleIds, s.id];
                          if (next.length > 0) updateDrillConfig({ scaleIds: next });
                        }}
                        className={`ff-btn-chip rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                          active ? 'ff-tone-accent' : 'ff-tone-neutral'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                borderColor: 'var(--accent-border)',
                                color: 'var(--accent-text)',
                              }
                            : {
                                backgroundColor: 'var(--bg-inset)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-muted)',
                              }
                        }
                      >
                        {s.name.split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 弦与品区 */}
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-semibold text-[var(--text-secondary)]">限定弦</span>
                  <div className="flex gap-3 text-[13px] font-semibold">
                    <button
                      type="button"
                      onClick={() => updateDrillConfig({ strings: [0, 1, 2, 3, 4, 5] })}
                      className="ff-btn-icon rounded px-1 hover:underline"
                      style={{ color: 'var(--tone-cyan-text)' }}
                    >
                      全选
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDrillConfig({ strings: [4, 5] })}
                      className="ff-btn-icon rounded px-1 hover:underline"
                      style={{ color: 'var(--tone-cyan-text)' }}
                    >
                      5/6弦
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDrillConfig({ strings: [0, 1, 2] })}
                      className="ff-btn-icon rounded px-1 hover:underline"
                      style={{ color: 'var(--tone-cyan-text)' }}
                    >
                      1/2/3弦
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {([0, 1, 2, 3, 4, 5] as StringIndex[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleString(s)}
                      className={`ff-btn-chip rounded-xl border py-2 text-sm font-bold tabular-nums ${
                        drillConfig.strings.includes(s) ? 'ff-tone-accent' : 'ff-tone-neutral'
                      }`}
                      style={
                        drillConfig.strings.includes(s)
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent-border)',
                              color: 'var(--accent-text)',
                            }
                          : {
                              backgroundColor: 'var(--bg-inset)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }
                      }
                    >
                      {s + 1}弦
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-[var(--text-secondary)]">
                  品数范围：
                  <span className="tabular-nums text-[var(--text-primary)]">
                    {drillConfig.fretRange[0]} – {drillConfig.fretRange[1]} 品
                  </span>
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={drillConfig.fretRange[0]}
                    onChange={(e) =>
                      updateDrillConfig({
                        fretRange: [
                          Math.max(0, Math.min(drillConfig.fretRange[1], Number(e.target.value))),
                          drillConfig.fretRange[1],
                        ],
                      })
                    }
                    className="h-10 w-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                  />
                  <span className="text-sm text-[var(--text-muted)]">至</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={drillConfig.fretRange[1]}
                    onChange={(e) =>
                      updateDrillConfig({
                        fretRange: [
                          drillConfig.fretRange[0],
                          Math.max(drillConfig.fretRange[0], Math.min(24, Number(e.target.value))),
                        ],
                      })
                    }
                    className="h-10 w-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>
            </div>

            {/* 调性池 */}
            <div>
              <span className="mb-2 block text-sm font-semibold text-[var(--text-secondary)]">调性池</span>
              <div className="flex flex-wrap gap-2">
                {CANONICAL_12_ROOTS.map((r) => {
                  const active = drillConfig.rootIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleRoot(r.id)}
                      className={`ff-btn-chip rounded-lg border px-3 py-1.5 text-sm font-bold ${
                        active ? 'ff-tone-cyan' : 'ff-tone-neutral'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--tone-cyan-bg)',
                              borderColor: 'var(--tone-cyan-border)',
                              color: 'var(--tone-cyan-text)',
                            }
                          : {
                              backgroundColor: 'var(--bg-inset)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }
                      }
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 轮次与启动 */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-secondary)]">
                <label className="flex items-center gap-2">
                  <span className="font-semibold">题数</span>
                  <select
                    value={drillConfig.questionCount}
                    onChange={(e) => updateDrillConfig({ questionCount: Number(e.target.value) })}
                    className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-sm text-[var(--text-primary)] outline-none"
                  >
                    <option value={10}>10 题</option>
                    <option value={20}>20 题</option>
                    <option value={0}>无限</option>
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <span className="font-semibold">限时</span>
                  <select
                    value={drillConfig.timeLimitSec}
                    onChange={(e) => updateDrillConfig({ timeLimitSec: Number(e.target.value) })}
                    className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-sm text-[var(--text-primary)] outline-none"
                  >
                    <option value={0}>不限时</option>
                    <option value={5}>5 秒/题</option>
                    <option value={8}>8 秒/题</option>
                    <option value={12}>12 秒/题</option>
                  </select>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={drillConfig.smartWeighted}
                    onChange={(e) => updateDrillConfig({ smartWeighted: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                  薄弱加权抽题
                </label>
              </div>

              <button
                type="button"
                onClick={() => void startSession(drillConfig)}
                className="ff-btn-cta ff-btn-cta-accent ff-tone-accent inline-flex items-center gap-2 px-7 py-3 text-base font-bold shadow-sm"
              >
                <Play className="h-4 w-4 fill-current" /> 开始训练
              </button>
            </div>
            </div>
            )}
          </section>
        )}
      </div>
    );
  }

  // === 结算阶段 ===
  if (phase === 'summary') {
    const accuracyPct = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
    const avgMs = totalAnswered > 0 ? Math.round(totalResponseMs / totalAnswered) : 0;
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center shadow-lg sm:p-7">
        <Trophy className="mx-auto h-11 w-11 text-amber-500" />
        <h2 className="mt-3 text-2xl font-extrabold text-[var(--text-primary)]">本轮训练结算</h2>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          {activeConfig.inputMode === 'mic' ? '持琴麦克风模式' : '无琴点击模式'} · 结果已写入本地记忆库
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 sm:p-4">
            <div className="text-xl font-extrabold tabular-nums sm:text-3xl" style={{ color: 'var(--tone-emerald-text)' }}>
              {accuracyPct}%
            </div>
            <div className="mt-1 text-xs font-medium text-[var(--text-secondary)] sm:text-[13px]">
              正确率 ({correctCount}/{totalAnswered})
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 sm:p-4">
            <div className="text-xl font-extrabold tabular-nums sm:text-3xl" style={{ color: 'var(--tone-cyan-text)' }}>
              {avgMs}ms
            </div>
            <div className="mt-1 text-xs font-medium text-[var(--text-secondary)] sm:text-[13px]">平均反应耗时</div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 sm:p-4">
            <div className="text-xl font-extrabold tabular-nums sm:text-3xl" style={{ color: 'var(--accent-text)' }}>
              {bestStreak}
            </div>
            <div className="mt-1 text-xs font-medium text-[var(--text-secondary)] sm:text-[13px]">最长连击</div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void startSession(activeConfig)}
            className="ff-btn-cta ff-btn-cta-accent ff-tone-accent inline-flex items-center gap-1.5 px-6 py-2.5 text-sm font-bold"
          >
            <RotateCcw className="h-4 w-4" /> 再来一轮
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <BarChart3 className="h-4 w-4" /> 查看热力图
          </button>
          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="ff-btn-tactile ff-tone-neutral rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            返回配置
          </button>
        </div>
      </section>
    );
  }

  // === 训练竞技场 ===
  if (!question) return null;

  const isMicHud = question.inputMode === 'mic';
  const progressText =
    activeConfig.questionCount > 0
      ? `${questionIndex} / ${activeConfig.questionCount}`
      : `第 ${questionIndex} 题`;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* 顶部进度与操作栏（支持收起为极简状态条） */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs sm:gap-3 sm:px-4 sm:py-2.5 sm:text-sm">
        <div className="flex flex-wrap items-center gap-2.5 tabular-nums sm:gap-4">
          <span className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 font-bold text-[var(--text-primary)] sm:px-2.5">
            {progressText}
          </span>
          <span className="font-semibold" style={{ color: 'var(--tone-emerald-text)' }}>
            对 {correctCount}
          </span>
          <span className="text-[var(--text-secondary)]">共 {totalAnswered}</span>
          <span className="font-semibold" style={{ color: 'var(--accent-text)' }}>
            连击 {currentStreak}
          </span>
          {activeConfig.timeLimitSec > 0 && (
            <span
              className="font-bold"
              style={{
                color: remainingSec <= 2 ? 'var(--tone-rose-text)' : 'var(--tone-cyan-text)',
              }}
            >
              剩余 {remainingSec}s
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {!toolbarCard.collapsed && (
            <>
              <select
                aria-label="答对停留时间"
                value={correctDwell}
                onChange={(e) =>
                  handleChangeCorrectDwell(e.target.value as '1s' | '2.5s' | '4s' | 'manual')
                }
                className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-xs font-bold text-[var(--text-primary)] outline-none sm:hidden"
              >
                <option value="1s">停留 1s</option>
                <option value="2.5s">停留 2.5s</option>
                <option value="4s">停留 4s</option>
                <option value="manual">停留 手动</option>
              </select>
              <div className="hidden items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-[12px] sm:flex">
                <span className="px-1.5 font-semibold text-[var(--text-muted)]">答对停留</span>
                {(
                  [
                    { id: '1s', label: '1s' },
                    { id: '2.5s', label: '2.5s' },
                    { id: '4s', label: '4s' },
                    { id: 'manual', label: '手动' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeCorrectDwell(opt.id)}
                    className={`ff-btn-chip ff-tone-accent rounded-md border border-transparent px-2 py-1 font-bold ${
                      correctDwell === opt.id
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setHintLevel((lv) => (lv === 0 ? 1 : lv === 1 ? 2 : 0))}
                className="ff-btn-tactile ff-tone-neutral rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] sm:px-3 sm:py-1.5 sm:text-sm"
              >
                {hintLevel === 0 ? '提示 (1/2)' : hintLevel === 1 ? '进一步提示 (2/2)' : '隐藏提示'}
              </button>
              {question.theoryRef && (
                <button
                  type="button"
                  onClick={() => setShowInlineTheory((v) => !v)}
                  className={`ff-btn-tactile inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-sm ${
                    showInlineTheory ? 'ff-tone-cyan' : 'ff-tone-neutral'
                  }`}
                  style={
                    showInlineTheory
                      ? {
                          backgroundColor: 'var(--tone-cyan-bg)',
                          borderColor: 'var(--tone-cyan-border)',
                          color: 'var(--tone-cyan-text)',
                        }
                      : {
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> 乐理速解
                </button>
              )}
              <button
                type="button"
                onClick={() => handleQuestionResolved(false, question, true)}
                className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:px-3 sm:py-1.5 sm:text-sm"
              >
                <SkipForward className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> 跳过/看答案
              </button>
              <button
                type="button"
                onClick={() =>
                  finishSession(
                    correctCount,
                    totalAnswered,
                    totalResponseMs,
                    bestStreak,
                    sessionWeakKeys,
                    activeConfig,
                  )
                }
                className="ff-btn-tactile ff-tone-rose rounded-lg border px-2.5 py-1 text-xs font-semibold sm:px-3 sm:py-1.5 sm:text-sm"
                style={{
                  backgroundColor: 'var(--tone-rose-bg)',
                  borderColor: 'var(--tone-rose-border)',
                  color: 'var(--tone-rose-text)',
                }}
              >
                结束并结算
              </button>
            </>
          )}
          <CardCollapseButton
            collapsed={toolbarCard.collapsed}
            onToggle={toolbarCard.toggle}
            labelCollapsed="操作"
            labelExpanded="收起"
          />
        </div>
      </div>

      {/* 题面 HUD（收起后保留单行精简题干摘要，不挡指板且不忘题） */}
      <section
        className={`rounded-2xl border shadow-sm transition ${
          hudCard.collapsed ? 'px-3 py-2 sm:px-4 sm:py-2.5' : 'p-3.5 sm:p-5'
        }`}
        style={
          feedbackState === 'correct'
            ? {
                backgroundColor: 'var(--tone-emerald-bg)',
                borderColor: 'var(--tone-emerald-border)',
              }
            : feedbackState === 'wrong' || feedbackState === 'revealed'
              ? {
                  backgroundColor: 'var(--tone-rose-bg)',
                  borderColor: 'var(--tone-rose-border)',
                }
              : {
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }
        }
      >
        {hudCard.collapsed ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-bold tabular-nums text-[var(--text-primary)]">
                {progressText}
              </span>
              <span className="truncate text-sm font-extrabold text-[var(--text-primary)]">
                {question.promptTitle}
              </span>
              {feedbackState === 'correct' && (
                <span
                  className="shrink-0 text-xs font-bold"
                  style={{ color: 'var(--tone-emerald-text)' }}
                >
                  正确
                </span>
              )}
              {(feedbackState === 'wrong' || feedbackState === 'revealed') && (
                <span
                  className="shrink-0 text-xs font-bold"
                  style={{ color: 'var(--tone-rose-text)' }}
                >
                  {question.subMode === 'name-note' ? question.expectedNoteLabel : '已揭晓'}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {feedbackState !== 'idle' && (
                <>
                  <button
                    type="button"
                    onClick={handleReplayAnswer}
                    aria-label="重听答案"
                    className="ff-btn-icon rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-[var(--text-primary)]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleManualAdvance}
                    className="ff-btn-cta ff-btn-cta-accent ff-tone-accent px-3 py-1 text-xs font-bold"
                  >
                    下一题
                  </button>
                </>
              )}
              <CardCollapseButton
                collapsed={hudCard.collapsed}
                onToggle={hudCard.toggle}
                labelCollapsed="展开题卡"
                labelExpanded="收起题卡"
              />
            </div>
          </div>
        ) : (
        <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {question.badgeText && (
              <span
                className="inline-block rounded-full px-3 py-0.5 text-[13px] font-bold"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                {question.badgeText}
              </span>
            )}
            <h2
              className={`mt-2 font-extrabold tracking-tight text-[var(--text-primary)] ${
                isMicHud ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-3xl'
              }`}
            >
              {question.promptTitle}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)] sm:mt-1.5 sm:text-[15px]">
              {question.promptSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {feedbackState === 'correct' && (
              <span
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--tone-emerald-bg)',
                  borderColor: 'var(--tone-emerald-border)',
                  color: 'var(--tone-emerald-text)',
                }}
              >
                <CheckCircle2 className="h-5 w-5" /> 回答正确
              </span>
            )}
            {(feedbackState === 'wrong' || feedbackState === 'revealed') && (
              <span
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--tone-rose-bg)',
                  borderColor: 'var(--tone-rose-border)',
                  color: 'var(--tone-rose-text)',
                }}
              >
                <XCircle className="h-5 w-5" />
                {question.subMode === 'name-note'
                  ? `正确答案：${question.expectedNoteLabel}`
                  : '已显示答案'}
              </span>
            )}
            <CardCollapseButton
              collapsed={hudCard.collapsed}
              onToggle={hudCard.toggle}
              labelCollapsed="展开题卡"
              labelExpanded="收起"
            />
          </div>
        </div>

        {/* 持琴分解琶音 / 多音目标点亮槽位 */}
        {isMicHud && question.targetMidis.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {question.targetMidis.map((midi, idx) => {
              const done = hitMidis.has(midi);
              return (
                <div
                  key={`${midi}-${idx}`}
                  className="rounded-xl border px-3.5 py-1.5 font-mono text-base font-bold tabular-nums transition"
                  style={
                    done
                      ? {
                          backgroundColor: 'var(--tone-emerald-bg)',
                          borderColor: 'var(--tone-emerald-border)',
                          color: 'var(--tone-emerald-text)',
                        }
                      : {
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  {question.targetMidiLabels[idx] ?? formatMidiNoteName(midi, question.preferFlat)}
                </div>
              );
            })}
            {!liveMic.active && (
              <span className="text-sm font-medium" style={{ color: 'var(--tone-amber-text)' }}>
                提示：点击底部「持琴收音」开启麦克风 / 声卡实时判题
              </span>
            )}
          </div>
        )}

        {/* 多目标点击进度 */}
        {!isMicHud && question.targetPositions.length > 1 && (
          <div className="mt-3 text-sm font-semibold tabular-nums" style={{ color: 'var(--tone-cyan-text)' }}>
            已点亮 {hitCellKeys.size} / {question.targetPositions.length} 个目标音位
          </div>
        )}

        {/* 两级渐进提示 */}
        {hintLevel >= 1 && (
          <div
            className="mt-3.5 space-y-2 rounded-xl border px-4 py-3 text-[15px] leading-7"
            style={{
              backgroundColor: 'var(--tone-amber-bg)',
              borderColor: 'var(--tone-amber-border)',
              color: 'var(--text-primary)',
            }}
          >
            <div>
              <strong style={{ color: 'var(--tone-amber-text)' }}>提示 1/2：</strong>
              {question.hintSteps?.[0] ?? question.hint}
            </div>
            {hintLevel >= 2 && question.hintSteps?.[1] && (
              <div className="border-t border-[var(--tone-amber-border)] pt-2">
                <strong style={{ color: 'var(--tone-amber-text)' }}>提示 2/2：</strong>
                {question.hintSteps[1]}
              </div>
            )}
          </div>
        )}

        {/* 答对后的停留确认条（无琴点击与持琴模式通用） */}
        {feedbackState === 'correct' && (
          <div
            className="mt-3.5 flex flex-wrap items-center justify-between gap-4 rounded-xl border px-4 py-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--tone-emerald-border)',
            }}
          >
            <div className="space-y-1 text-[14px] leading-relaxed">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold" style={{ color: 'var(--tone-emerald-text)' }}>
                  正确答案位置与解析
                </span>
                <span className="text-[12px] text-[var(--text-muted)]">
                  {correctDwell === 'manual'
                    ? '已暂停，按 Enter 或点击下一题'
                    : `${correctDwell} 后自动下一题`}
                </span>
              </div>
              <p className="text-[var(--text-primary)]">{question.explanation ?? question.hint}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleReplayAnswer}
                className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Volume2 className="h-4 w-4" /> 重听答案
              </button>
              <button
                type="button"
                onClick={handleManualAdvance}
                className="ff-btn-cta ff-btn-cta-accent ff-tone-accent px-4.5 py-2 text-sm font-bold"
              >
                下一题 (Enter)
              </button>
            </div>
          </div>
        )}

        {/* 答错 / 跳过后的推算解析 */}
        {(feedbackState === 'wrong' || feedbackState === 'revealed') && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3.5">
            <div className="space-y-1 text-[15px] leading-7">
              <div className="text-sm font-bold" style={{ color: 'var(--tone-rose-text)' }}>
                推算解析
              </div>
              <p className="text-[var(--text-primary)]">{question.explanation ?? question.hint}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleReplayAnswer}
                className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Volume2 className="h-4 w-4" /> 重听答案
              </button>
              <button
                type="button"
                onClick={handleManualAdvance}
                className="ff-btn-cta ff-btn-cta-accent ff-tone-accent px-4.5 py-2 text-sm font-bold"
              >
                下一题{tier !== 'advanced' ? ' (Enter)' : ''}
              </button>
            </div>
          </div>
        )}

        {showInlineTheory && question.theoryRef && (
          <div className="mt-3.5">
            <TheoryGuideCard
              compact
              defaultExpanded
              mode={question.theoryRef.kind}
              rootSpec={getRootSpecById(question.theoryRef.rootId)}
              chordId={question.theoryRef.kind === 'chord' ? question.theoryRef.chordId : 'maj'}
              scaleId={question.theoryRef.kind === 'scale' ? question.theoryRef.scaleId : 'major'}
              proficiencyLevel={tier}
            />
          </div>
        )}
        </>
        )}
      </section>

      {/* 主指板 */}
      <FretboardSVG
        tuning={tuning}
        fretCount={Math.max(settings.fretCount, question.focusRange[1] > 12 ? 15 : 12) as 12 | 15 | 24}
        leftHanded={settings.leftHanded}
        woodTheme={settings.woodTheme}
        markers={markers}
        focusRange={question.focusRange}
        mutedStrings={question.mutedStrings}
        largeDisplay={settings.fontScale === 'large'}
        orientationMode={settings.mobileOrientation}
        showOrientationControls
        onChangeOrientationMode={(mode) => void handleChangeOrientation(mode)}
        onOpenRotatedOverlay={() => setRotatedOpen(true)}
        errorCellKey={errorCellKey}
        successCellKeys={Array.from(hitCellKeys)}
        onCellClick={handleCellClick}
      />

      {/* 无琴「认音名」快捷作答键盘 */}
      {question.subMode === 'name-note' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-sm sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-[var(--text-secondary)] sm:text-sm">
              选择高亮品格对应的音名{activeConfig.onlyNaturalNotes ? '（当前仅考自然音）' : ''}
            </div>
            <CardCollapseButton
              collapsed={keyboardCard.collapsed}
              onToggle={keyboardCard.toggle}
            />
          </div>
          {!keyboardCard.collapsed && (
          <div
            className={`mt-2.5 grid gap-1.5 sm:mt-3 sm:gap-2.5 ${
              activeConfig.onlyNaturalNotes ? 'grid-cols-7' : 'grid-cols-4 sm:grid-cols-6 md:grid-cols-12'
            }`}
          >
            {(activeConfig.onlyNaturalNotes
              ? CANONICAL_12_ROOTS.filter((r) => r.accidental === 0)
              : CANONICAL_12_ROOTS
            ).map((r) => {
              const isExpected =
                feedbackState !== 'idle' && r.pitchClass === question.expectedPitchClass;
              return (
                <button
                  key={r.id}
                  type="button"
                  disabled={feedbackState !== 'idle'}
                  onClick={() => handlePitchClassGuess(r.pitchClass)}
                  className={`ff-btn-chip rounded-xl border py-2.5 text-sm font-extrabold disabled:opacity-55 sm:py-3.5 sm:text-base ${
                    isExpected ? 'ff-tone-emerald' : 'ff-tone-neutral'
                  }`}
                  style={
                    isExpected
                      ? {
                          backgroundColor: 'var(--tone-emerald-bg)',
                          borderColor: 'var(--tone-emerald-border)',
                          color: 'var(--tone-emerald-text)',
                        }
                      : {
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  {r.label}
                </button>
              );
            })}
          </div>
          )}
        </section>
      )}

      <RotatedFretboardModal
        open={rotatedOpen && phase === 'active' && Boolean(question)}
        onClose={() => setRotatedOpen(false)}
        title={`${progressText} · ${question.promptTitle}`}
        subtitle={
          feedbackState === 'correct'
            ? '回答正确'
            : feedbackState === 'wrong' || feedbackState === 'revealed'
              ? '已显示答案'
              : question.badgeText
        }
        headerActions={
          <>
            {feedbackState === 'idle' ? (
              <button
                type="button"
                onClick={() => handleQuestionResolved(false, question, true)}
                className="ff-btn-tactile ff-tone-neutral rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]"
              >
                看答案
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleReplayAnswer}
                  aria-label="重听答案"
                  className="ff-btn-icon rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-primary)]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleManualAdvance}
                  className="ff-btn-cta ff-btn-cta-accent ff-tone-accent px-3 py-1 text-xs font-bold"
                >
                  下一题
                </button>
              </>
            )}
          </>
        }
      >
        {(sv) => (
          <FretboardSVG
            tuning={tuning}
            fretCount={Math.max(settings.fretCount, question.focusRange[1] > 12 ? 15 : 12) as 12 | 15 | 24}
            leftHanded={settings.leftHanded}
            woodTheme={settings.woodTheme}
            markers={markers}
            focusRange={question.focusRange}
            mutedStrings={question.mutedStrings}
            largeDisplay={settings.fontScale === 'large'}
            stageViewport={sv}
            errorCellKey={errorCellKey}
            successCellKeys={Array.from(hitCellKeys)}
            onCellClick={handleCellClick}
          />
        )}
      </RotatedFretboardModal>
    </div>
  );
}
