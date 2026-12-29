import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Target,
  BarChart3,
  FlipHorizontal2,
  SlidersHorizontal,
  Sun,
  Moon,
  Type,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Minimize2,
  Smartphone,
  X,
  HelpCircle,
  RotateCcw,
} from 'lucide-react';
import { AudioControlDock } from './components/audio/AudioControlDock';
import { GuidedTourOverlay } from './components/onboarding/GuidedTourOverlay';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import {
  NavIndicatorGroup,
  type NavIndicatorChangeMeta,
} from './components/ui/NavIndicatorGroup';
import { ExploreView } from './views/ExploreView';
import { PracticeView } from './views/PracticeView';
import { AnalyticsView } from './views/AnalyticsView';
import { setAudioOutputDevice } from './core/audio/audioContext';
import {
  EMPTY_AUDIO_DEVICE_SNAPSHOT,
  decideDeviceChangePlan,
  diffAudioDeviceSnapshots,
  enumerateAudioDevices,
  queryMicPermissionState,
  subscribeAudioDeviceChanges,
  type AudioDeviceSnapshot,
  type AudioNoticePayload,
} from './core/audio/audioDevices';
import { MicPitchMonitor } from './core/audio/micInput';
import type { StabilizedNoteEvent } from './core/audio/yinPitch';
import { PROFICIENCY_LEVELS } from './core/music/proficiency';
import { applyMobileOrientation } from './core/ui/orientation';
import { ThemeRevealController, applyThemeDomAttributes } from './core/ui/themeReveal';
import type { ColorTheme, MobileOrientationMode } from './core/training/types';
import { useAppStore, type AppTab } from './store/useAppStore';

export function App() {
  const hydrated = useAppStore((s) => s.hydrated);
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setProficiencyLevel = useAppStore((s) => s.setProficiencyLevel);
  const getAllTunings = useAppStore((s) => s.getAllTunings);
  const hydrate = useAppStore((s) => s.hydrate);
  const liveMic = useAppStore((s) => s.liveMic);
  const setLiveMic = useAppStore((s) => s.setLiveMic);
  const headerCollapsed = useAppStore((s) => s.headerCollapsed);
  const setHeaderCollapsed = useAppStore((s) => s.setHeaderCollapsed);
  const focusMode = useAppStore((s) => s.focusMode);
  const setFocusMode = useAppStore((s) => s.setFocusMode);
  const orientationHint = useAppStore((s) => s.orientationHint);
  const setOrientationHint = useAppStore((s) => s.setOrientationHint);
  const practicePhase = useAppStore((s) => s.practicePhase);
  const activeTourPage = useAppStore((s) => s.activeTourPage);
  const startTour = useAppStore((s) => s.startTour);
  const resetAllTours = useAppStore((s) => s.resetAllTours);

  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef<HTMLDivElement | null>(null);
  const orientationHintTimerRef = useRef<number | null>(null);
  const [audioSnapshot, setAudioSnapshot] = useState<AudioDeviceSnapshot>(
    EMPTY_AUDIO_DEVICE_SNAPSHOT,
  );
  const deviceSnapshotRef = useRef<AudioDeviceSnapshot>(EMPTY_AUDIO_DEVICE_SNAPSHOT);
  const hasUserGestureRef = useRef(false);
  const noticeSeqRef = useRef(0);

  const micMonitorRef = useRef<MicPitchMonitor | null>(null);
  const micListenerRef = useRef<((ev: StabilizedNoteEvent) => void) | null>(null);
  const themeRevealRef = useRef<ThemeRevealController | null>(null);

  if (!micMonitorRef.current) {
    micMonitorRef.current = new MicPitchMonitor();
  }
  if (!themeRevealRef.current) {
    themeRevealRef.current = new ThemeRevealController();
  }

  const pushAudioNotice = useCallback(
    (payload: AudioNoticePayload | null) => {
      if (!payload) {
        setLiveMic({ notice: null });
        return;
      }
      noticeSeqRef.current += 1;
      setLiveMic({ notice: { id: noticeSeqRef.current, ...payload } });
    },
    [setLiveMic],
  );

  const refreshAudioSnapshot = useCallback(async (): Promise<AudioDeviceSnapshot> => {
    const snap = await enumerateAudioDevices();
    deviceSnapshotRef.current = snap;
    setAudioSnapshot(snap);
    return snap;
  }, []);

  useEffect(() => {
    void hydrate();
    const markGesture = () => {
      hasUserGestureRef.current = true;
    };
    window.addEventListener('pointerdown', markGesture, { capture: true, passive: true });
    window.addEventListener('keydown', markGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', markGesture, { capture: true });
      window.removeEventListener('keydown', markGesture, { capture: true });
      micMonitorRef.current?.stop();
      themeRevealRef.current?.cleanup();
    };
  }, [hydrate]);

  // 同步双主题与字号倍率到根节点
  useEffect(() => {
    applyThemeDomAttributes(settings.colorTheme);
    themeRevealRef.current?.syncExternalTheme(settings.colorTheme);
    document.documentElement.dataset.fontScale = settings.fontScale;
  }, [settings.colorTheme, settings.fontScale]);

  const handleSwitchTheme = useCallback(
    (nextTheme: ColorTheme, meta?: NavIndicatorChangeMeta) => {
      themeRevealRef.current?.switchTheme({
        nextTheme,
        currentTheme: settings.colorTheme,
        event: meta?.event ?? null,
        triggerElement: meta?.triggerElement ?? null,
        onCommit: (theme) => updateSettings({ colorTheme: theme }),
      });
    },
    [settings.colorTheme, updateSettings],
  );

  // 点击外部或按 Esc 关闭偏好弹出层
  useEffect(() => {
    if (!prefsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (prefsRef.current && !prefsRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPrefsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [prefsOpen]);

  const registerMicListener = useCallback((cb: ((ev: StabilizedNoteEvent) => void) | null) => {
    micListenerRef.current = cb;
  }, []);

  const startMicRef = useRef<
    (
      overrideDeviceId?: string,
      opts?: { silentOnSuspend?: boolean },
    ) => Promise<{ ok: boolean; suspended: boolean; fellBackToDefault: boolean; activeLabel: string }>
  >(async () => ({ ok: false, suspended: false, fellBackToDefault: false, activeLabel: '' }));

  const handleTrackEnded = useCallback(async () => {
    const snap = await refreshAudioSnapshot();
    setLiveMic({ selectedDeviceId: '' });
    if (snap.rawInputCount > 0) {
      await startMicRef.current('');
      pushAudioNotice({
        tone: 'warning',
        message: '耳机/外接麦已断开，收音已自动回落至系统默认麦克风',
      });
    } else {
      setLiveMic({ active: false, activeDeviceLabel: '', lastFrame: null });
      pushAudioNotice({
        tone: 'warning',
        message: '当前麦克风已断开且无可用输入，收音已暂停',
      });
    }
  }, [pushAudioNotice, refreshAudioSnapshot, setLiveMic]);

  const startMic = useCallback(
    async (
      overrideDeviceId?: string,
      opts?: { silentOnSuspend?: boolean },
    ): Promise<{ ok: boolean; suspended: boolean; fellBackToDefault: boolean; activeLabel: string }> => {
      const monitor = micMonitorRef.current;
      if (!monitor) {
        return { ok: false, suspended: false, fellBackToDefault: false, activeLabel: '' };
      }
      setLiveMic({ error: null });
      const targetDeviceId =
        overrideDeviceId !== undefined
          ? overrideDeviceId
          : useAppStore.getState().liveMic.selectedDeviceId;

      const res = await monitor.start(targetDeviceId || undefined, {
        onFrame: (result) => {
          setLiveMic({ lastFrame: result });
        },
        onStableNote: (event) => {
          micListenerRef.current?.(event);
        },
        onError: (msg) => {
          setLiveMic({ active: false, activeDeviceLabel: '', error: msg, lastFrame: null });
        },
        onTrackEnded: () => {
          void handleTrackEnded();
        },
      });

      if (res.suspended) {
        setLiveMic({ active: false, activeDeviceLabel: '', lastFrame: null });
        if (opts?.silentOnSuspend) {
          pushAudioNotice({
            tone: 'info',
            message: '检测到新收音设备，点击一键开启持琴收音',
            actionLabel: '一键开启收音',
            actionDeviceId: targetDeviceId || undefined,
          });
        } else {
          setLiveMic({ error: '音频上下文未解锁，请点击页面后再启动收音。' });
        }
        return {
          ok: false,
          suspended: true,
          fellBackToDefault: res.fellBackToDefault,
          activeLabel: '',
        };
      }

      if (res.ok) {
        setLiveMic({
          active: true,
          activeDeviceLabel: res.activeLabel,
          error: null,
          ...(res.fellBackToDefault ? { selectedDeviceId: '' } : {}),
        });
        if (res.fellBackToDefault) {
          pushAudioNotice({
            tone: 'warning',
            message: '指定麦克风暂不可用，已自动回落至系统默认麦克风',
          });
        }
        await refreshAudioSnapshot();
      } else {
        setLiveMic({ active: false, activeDeviceLabel: '' });
      }

      return {
        ok: res.ok,
        suspended: false,
        fellBackToDefault: res.fellBackToDefault,
        activeLabel: res.activeLabel,
      };
    },
    [handleTrackEnded, pushAudioNotice, refreshAudioSnapshot, setLiveMic],
  );

  startMicRef.current = startMic;

  useEffect(() => {
    let active = true;
    void refreshAudioSnapshot();

    const unsubscribe = subscribeAudioDeviceChanges(() => {
      if (!active) return;
      void (async () => {
        const prevSnap = deviceSnapshotRef.current;
        const nextSnap = await refreshAudioSnapshot();
        if (!active) return;

        const diff = diffAudioDeviceSnapshots(prevSnap, nextSnap);
        if (diff.isPermissionUnlock) return;

        const store = useAppStore.getState();
        const micPermission = await queryMicPermissionState();
        if (!active) return;

        const plan = decideDeviceChangePlan(diff, {
          micActive: store.liveMic.active || Boolean(micMonitorRef.current?.isActive()),
          selectedInputId: store.liveMic.selectedDeviceId,
          selectedOutputId: store.settings.preferredOutputDeviceId,
          autoSwitchNewMic: store.settings.autoSwitchNewMic,
          autoStartMicOnPlug: store.settings.autoStartMicOnPlug,
          lockMicDevice: store.settings.lockMicDevice,
          micPermission,
          hasUserGesture: hasUserGestureRef.current,
          nextSnapshot: nextSnap,
        });

        if (plan.outputChanged) {
          await setAudioOutputDevice(plan.nextOutputId);
          store.updateSettings({ preferredOutputDeviceId: plan.nextOutputId });
        }

        if (plan.nextInputId !== store.liveMic.selectedDeviceId) {
          store.setLiveMic({ selectedDeviceId: plan.nextInputId });
        }

        if (plan.inputAction === 'restart' || plan.inputAction === 'start') {
          const res = await startMicRef.current(plan.nextInputId, {
            silentOnSuspend: plan.inputAction === 'start',
          });
          if (plan.notice && !res.suspended && !res.fellBackToDefault && res.ok) {
            pushAudioNotice(plan.notice);
          }
        } else if (plan.inputAction === 'stop') {
          micMonitorRef.current?.stop();
          store.setLiveMic({ active: false, activeDeviceLabel: '', lastFrame: null });
          if (plan.notice) pushAudioNotice(plan.notice);
        } else if (plan.notice) {
          pushAudioNotice(plan.notice);
        }
      })();
    }, 300);

    return () => {
      active = false;
      unsubscribe();
    };
  }, [pushAudioNotice, refreshAudioSnapshot]);

  const ensureMicStarted = useCallback(async () => {
    hasUserGestureRef.current = true;
    if (micMonitorRef.current?.isActive()) return;
    await startMic();
  }, [startMic]);

  const toggleMic = useCallback(async () => {
    hasUserGestureRef.current = true;
    const monitor = micMonitorRef.current;
    if (!monitor) return;
    if (liveMic.active) {
      monitor.stop();
      setLiveMic({ active: false, activeDeviceLabel: '', lastFrame: null, error: null });
    } else {
      await startMic();
    }
  }, [liveMic.active, setLiveMic, startMic]);

  const handleSelectInputDevice = useCallback(
    async (deviceId: string) => {
      hasUserGestureRef.current = true;
      setLiveMic({ selectedDeviceId: deviceId, error: null });
      const isRunning = useAppStore.getState().liveMic.active || Boolean(micMonitorRef.current?.isActive());
      if (isRunning) {
        const res = await startMic(deviceId);
        if (res.ok && !res.fellBackToDefault) {
          pushAudioNotice({
            tone: 'success',
            message: `已切换收音设备：${res.activeLabel}`,
          });
        }
      }
    },
    [pushAudioNotice, setLiveMic, startMic],
  );

  const handleSelectOutputDevice = useCallback(
    async (sinkId: string) => {
      hasUserGestureRef.current = true;
      const res = await setAudioOutputDevice(sinkId);
      if (res.fellBackToDefault) {
        updateSettings({ preferredOutputDeviceId: '' });
        pushAudioNotice({
          tone: 'warning',
          message: '所选播放输出设备已断开，已回落至系统默认外放',
        });
        return;
      }
      if (!res.ok) {
        pushAudioNotice({
          tone: 'warning',
          message: res.error || '切换播放输出设备失败',
        });
        return;
      }
      updateSettings({ preferredOutputDeviceId: sinkId });
      const matched = deviceSnapshotRef.current.outputs.find((o) => o.deviceId === sinkId);
      const label = sinkId === ''
        ? deviceSnapshotRef.current.defaultOutputLabel || '系统默认外放'
        : matched?.label || '已选输出设备';
      pushAudioNotice({
        tone: 'success',
        message: `播放输出已切换至：${label}`,
      });
    },
    [pushAudioNotice, updateSettings],
  );

  const handlePromptStartMic = useCallback(
    async (deviceId?: string) => {
      hasUserGestureRef.current = true;
      pushAudioNotice(null);
      if (deviceId !== undefined) {
        setLiveMic({ selectedDeviceId: deviceId });
      }
      await startMic(deviceId);
    },
    [pushAudioNotice, setLiveMic, startMic],
  );

  const allTunings = getAllTunings();

  const handleSelectOrientation = useCallback(
    async (mode: MobileOrientationMode) => {
      updateSettings({ mobileOrientation: mode });
      const res = await applyMobileOrientation(mode);
      if (orientationHintTimerRef.current !== null) {
        window.clearTimeout(orientationHintTimerRef.current);
        orientationHintTimerRef.current = null;
      }
      if (res.notice) {
        setOrientationHint(res.notice);
        orientationHintTimerRef.current = window.setTimeout(() => {
          setOrientationHint(null);
          orientationHintTimerRef.current = null;
        }, 5500);
      } else {
        setOrientationHint(null);
      }
    },
    [setOrientationHint, updateSettings],
  );

  useEffect(() => {
    return () => {
      if (orientationHintTimerRef.current !== null) {
        window.clearTimeout(orientationHintTimerRef.current);
      }
    };
  }, []);

  // 按页首次自动触发气泡引导（仅限完成旧弹窗的新用户，绝不打断训练答题态）
  useEffect(() => {
    if (!hydrated || !settings.hasCompletedOnboarding || activeTourPage) return;
    if (settings.completedTours[activeTab]) return;
    if (activeTab === 'practice' && practicePhase !== 'setup') return;
    const timer = window.setTimeout(() => {
      startTour(activeTab);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [
    activeTab,
    activeTourPage,
    hydrated,
    practicePhase,
    settings.completedTours,
    settings.hasCompletedOnboarding,
    startTour,
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* 顶栏收起态：右上角半透明随屏悬浮还原胶囊 */}
      {headerCollapsed && (
        <div className="pt-safe fixed right-2.5 top-2.5 z-40 flex items-center gap-1.5">
          {focusMode && (
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="ff-btn-tactile ff-tone-accent inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold shadow-lg backdrop-blur-md hover:opacity-95"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-text)',
              }}
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>退出专注</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setHeaderCollapsed(false)}
            aria-label="展开顶栏"
            className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] shadow-lg backdrop-blur-md hover:border-[var(--accent-border)]"
            style={{ backgroundColor: 'var(--bg-header)' }}
          >
            <ChevronDown className="h-3.5 w-3.5" />
            <span>展开顶栏</span>
          </button>
        </div>
      )}

      {/* 方向切换轻量提示条 */}
      {orientationHint && (
        <div
          role="status"
          className="fixed inset-x-3 top-14 z-40 mx-auto flex max-w-lg items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--tone-amber-border)',
            color: 'var(--tone-amber-text)',
          }}
        >
          <span>{orientationHint}</span>
          <button
            type="button"
            onClick={() => setOrientationHint(null)}
            aria-label="关闭方向提示"
            className="ff-btn-icon shrink-0 rounded p-0.5 opacity-80 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 顶栏：永久随屏跟随，支持一键专注与单独收起 */}
      {!headerCollapsed && (
      <header
        className="adaptive-sticky-header pt-safe z-30 border-b border-[var(--border-subtle)] backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-header)' }}
      >
        <div className="mx-auto flex max-w-7xl flex-nowrap items-center justify-between gap-2 px-3 py-2 sm:px-5 sm:py-2.5 lg:px-6 lg:py-3">
          {/* 1. 品牌 */}
          <div className="flex shrink-0 items-center gap-2">
            <img
              src="/icon.svg"
              alt="FretForge"
              className="h-7 w-7 rounded-lg shadow-sm sm:h-8 sm:w-8"
            />
            <div className="leading-tight">
              <div className="text-sm font-extrabold tracking-tight text-[var(--text-primary)] sm:text-base">
                FretForge
              </div>
              <div className="hidden text-[12px] text-[var(--text-muted)] lg:block">
                吉他指板工坊
              </div>
            </div>
          </div>

          {/* 2. 主导航（手机端移至底部单行 Tab 栏） */}
          <nav className="hidden sm:block" aria-label="主导航" data-tour="desktop-nav">
            <NavIndicatorGroup
              ariaLabel="主导航"
              value={activeTab}
              onChange={(id) => setActiveTab(id)}
              className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
              items={(
                [
                  { id: 'explore', label: '探索指板', shortLabel: '探索', icon: Compass },
                  { id: 'practice', label: '训练工坊', shortLabel: '训练', icon: Target },
                  { id: 'analytics', label: '热力图与设置', shortLabel: '热力图', icon: BarChart3 },
                ] as const
              ).map(({ id, label, shortLabel, icon: Icon }) => ({
                id: id as AppTab,
                content: (
                  <>
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="md:hidden">{shortLabel}</span>
                    <span className="hidden md:inline">{label}</span>
                  </>
                ),
              }))}
              itemClassName={(isActive) =>
                `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-bold transition md:px-3.5 ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`
              }
            />
          </nav>

          {/* 3. 三档能力快切 + 4. 偏好设置弹层 */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <NavIndicatorGroup
              ariaLabel="能力档位切换"
              value={settings.proficiencyLevel}
              onChange={(id) => setProficiencyLevel(id, true)}
              className="flex items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 sm:p-1"
              items={PROFICIENCY_LEVELS.map((lvl) => ({
                id: lvl.id,
                content: lvl.shortLabel,
              }))}
              itemClassName={(isActive) =>
                `whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition sm:px-2.5 sm:text-[13px] ${
                  isActive
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`
              }
            />

            <div className="relative" ref={prefsRef}>
              <button
                type="button"
                onClick={() => setPrefsOpen((v) => !v)}
                aria-expanded={prefsOpen}
                aria-label="打开偏好设置"
                className={`ff-btn-tactile inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-sm font-semibold sm:px-3 sm:py-2 ${
                  prefsOpen
                    ? 'ff-tone-accent border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'ff-tone-neutral border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span className="hidden md:inline">偏好</span>
              </button>

              {prefsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/45 sm:hidden"
                    aria-hidden="true"
                    onClick={() => setPrefsOpen(false)}
                  />
                  <div className="fixed inset-x-3 top-14 z-50 max-h-[80dvh] space-y-4 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:max-h-[82dvh]">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-bold text-[var(--text-primary)]">
                        显示与指板偏好
                      </div>
                      <button
                        type="button"
                        onClick={() => setPrefsOpen(false)}
                        className="ff-btn-icon text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:hidden"
                      >
                        关闭
                      </button>
                    </div>

                  {/* 外观主题 */}
                  <div className="space-y-1.5">
                    <div className="text-[13px] font-semibold text-[var(--text-secondary)]">外观主题</div>
                    <NavIndicatorGroup<ColorTheme>
                      ariaLabel="外观主题"
                      value={settings.colorTheme}
                      onChange={(id, meta) => handleSwitchTheme(id, meta)}
                      className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
                      items={[
                        {
                          id: 'dark',
                          content: (
                            <>
                              <Moon className="h-4 w-4" /> 暖黑琴房
                            </>
                          ),
                        },
                        {
                          id: 'light',
                          content: (
                            <>
                              <Sun className="h-4 w-4" /> 乐谱浅色
                            </>
                          ),
                        },
                      ]}
                      itemClassName={(isActive) =>
                        `inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold transition ${
                          isActive
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`
                      }
                    />
                  </div>

                  {/* 阅读字号 */}
                  <div className="space-y-1.5">
                    <div className="text-[13px] font-semibold text-[var(--text-secondary)]">阅读字号</div>
                    <NavIndicatorGroup<'standard' | 'large'>
                      ariaLabel="阅读字号"
                      value={settings.fontScale}
                      onChange={(id) => updateSettings({ fontScale: id })}
                      className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
                      items={[
                        {
                          id: 'standard',
                          content: (
                            <>
                              <Type className="h-3.5 w-3.5" /> 标准
                            </>
                          ),
                        },
                        {
                          id: 'large',
                          content: (
                            <>
                              <Type className="h-4 w-4" /> 持琴大字
                            </>
                          ),
                        },
                      ]}
                      itemClassName={(isActive) =>
                        `inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold transition ${
                          isActive
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`
                      }
                    />
                  </div>

                  {/* 调弦 */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pref-tuning"
                      className="block text-[13px] font-semibold text-[var(--text-secondary)]"
                    >
                      调弦预设
                    </label>
                    <select
                      id="pref-tuning"
                      aria-label="选择调弦"
                      value={settings.currentTuningId}
                      onChange={(e) => updateSettings({ currentTuningId: e.target.value })}
                      className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                    >
                      {allTunings.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 品数与木纹 */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pref-frets"
                        className="block text-[13px] font-semibold text-[var(--text-secondary)]"
                      >
                        显示品数
                      </label>
                      <select
                        id="pref-frets"
                        aria-label="选择品数"
                        value={settings.fretCount}
                        onChange={(e) =>
                          updateSettings({ fretCount: Number(e.target.value) as 12 | 15 | 24 })
                        }
                        className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-sm tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                      >
                        <option value={12}>12 品</option>
                        <option value={15}>15 品</option>
                        <option value={24}>24 品</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[13px] font-semibold text-[var(--text-secondary)]">指板木纹</div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            woodTheme: settings.woodTheme === 'rosewood' ? 'maple' : 'rosewood',
                          })
                        }
                        className="ff-btn-tactile ff-tone-neutral h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                      >
                        {settings.woodTheme === 'rosewood' ? '玫瑰木' : '枫木'}
                      </button>
                    </div>
                  </div>

                  {/* 左手镜像 */}
                  <button
                    type="button"
                    onClick={() => updateSettings({ leftHanded: !settings.leftHanded })}
                    aria-label="切换左手镜像"
                    className={`ff-btn-tactile flex h-10 w-full items-center justify-between rounded-xl border px-3 text-sm font-semibold ${
                      settings.leftHanded
                        ? 'ff-tone-accent border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'ff-tone-neutral border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FlipHorizontal2 className="h-4 w-4" /> 持琴方向
                    </span>
                    <span>{settings.leftHanded ? '左手镜像' : '右手标准'}</span>
                  </button>

                  {/* 移动端横/竖屏模式 */}
                  <div className="space-y-1.5 lg:hidden">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)]">
                      <Smartphone className="h-3.5 w-3.5" /> 移动端屏幕方向
                    </div>
                    <NavIndicatorGroup<MobileOrientationMode>
                      ariaLabel="移动端屏幕方向"
                      value={settings.mobileOrientation}
                      onChange={(id) => void handleSelectOrientation(id)}
                      className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
                      items={[
                        { id: 'auto', content: '自动' },
                        { id: 'portrait', content: '竖屏' },
                        { id: 'landscape', content: '横屏' },
                      ]}
                      itemClassName={(isActive) =>
                        `rounded-lg py-1.5 text-xs font-bold transition ${
                          isActive
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`
                      }
                    />
                    <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                      Android 支持全屏锁横屏；iOS 可配合指板上方「90°横屏」浮层使用。
                    </p>
                  </div>

                  {/* 新手引导重置 */}
                  <div className="border-t border-[var(--border-subtle)] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        resetAllTours();
                        setPrefsOpen(false);
                        if (activeTab === 'practice' && practicePhase !== 'setup') {
                          setOrientationHint('已重置全部新手引导，返回配置页或切换页面后自动显示');
                          return;
                        }
                        startTour(activeTab);
                      }}
                      className="ff-btn-tactile ff-tone-neutral flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>重置全部新手引导</span>
                    </button>
                  </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'practice' && practicePhase !== 'setup') {
                  setOrientationHint('请先返回训练配置页查看训练工坊引导');
                  return;
                }
                startTour(activeTab);
              }}
              title="查看当前页新手引导"
              aria-label="查看当前页新手引导"
              className="ff-btn-icon inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] sm:p-2"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setFocusMode(true)}
              title="专注指板（一键收起顶底栏与周边卡片）"
              aria-label="进入专注指板模式"
              className="ff-btn-tactile ff-tone-accent inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] sm:px-2.5 sm:py-2"
            >
              <Maximize2 className="h-4 w-4" />
              <span className="hidden xl:inline">专注</span>
            </button>

            <button
              type="button"
              onClick={() => setHeaderCollapsed(true)}
              title="收起顶栏"
              aria-label="收起顶栏"
              className="ff-btn-icon inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:p-2"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      )}

      {/* 主工作区 */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-2.5 py-3 sm:px-5 sm:py-4 lg:px-6 lg:py-5">
        {activeTab === 'explore' && <ExploreView />}
        {activeTab === 'practice' && (
          <PracticeView
            registerMicListener={registerMicListener}
            ensureMicStarted={ensureMicStarted}
          />
        )}
        {activeTab === 'analytics' && <AnalyticsView />}
      </main>

      {/* 底部统一导航（手机端）与琴房音频控制条 */}
      <AudioControlDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        micMonitor={micMonitorRef.current}
        audioSnapshot={audioSnapshot}
        onMicToggle={toggleMic}
        onSelectInputDevice={handleSelectInputDevice}
        onSelectOutputDevice={handleSelectOutputDevice}
        onPromptStartMic={handlePromptStartMic}
        onDismissNotice={() => pushAudioNotice(null)}
      />

      {/* 首次访问轻量水平自选弹窗 */}
      {hydrated && !settings.hasCompletedOnboarding && (
        <OnboardingModal
          onSelect={(lvl) => setProficiencyLevel(lvl, true)}
          onDismiss={() => setProficiencyLevel('beginner', true)}
        />
      )}

      {/* 分页面聚光灯气泡新手引导 */}
      <GuidedTourOverlay />
    </div>
  );
}

export default App;
