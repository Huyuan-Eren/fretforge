import { create } from 'zustand';
import { DEFAULT_TUNING, PRESET_TUNINGS } from '../core/music/tunings';
import { getExploreDefaultsForTier } from '../core/music/proficiency';
import type {
  CagedShapeName,
  ChordId,
  DiatonicChordMode,
  ProficiencyLevel,
  ScaleId,
  SystemViewMode,
  TuningPreset,
} from '../core/music/types';
import { getDefaultDrillConfigForTier } from '../core/training/curriculum';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type DrillConfig,
  type MemoryItemStats,
  type SessionSummary,
} from '../core/training/types';
import {
  clearAllPracticeData,
  importBackupJson,
  loadPersistedState,
  saveCustomTunings,
  saveMemoryStats,
  saveSessions,
  saveSettings,
  type PersistedAppState,
} from '../core/training/storage';
import { updateMemoryStats } from '../core/training/srs';
import {
  setAudioOutputDevice,
  setMasterMuted,
  setMasterVolume,
} from '../core/audio/audioContext';
import type { PitchDetectionResult } from '../core/audio/yinPitch';

export type AppTab = 'explore' | 'practice' | 'analytics';

export type PracticePhase = 'setup' | 'active' | 'summary';

export type ExploreLabelMode = 'note' | 'jianpu' | 'degree' | 'note-jianpu' | 'both';

export interface ExploreState {
  rootId: string;
  scaleId: ScaleId;
  systemMode: SystemViewMode;
  selectedCagedShape: CagedShapeName | 'ALL';
  selectedNpsIndex: number;
  labelMode: ExploreLabelMode;
  overlayChordEnabled: boolean;
  overlayChordId: ChordId;
  overlayVoicingIndex: number;
  selectedDiatonicDegree: number | null;
  diatonicChordMode: DiatonicChordMode;
}

export interface AudioDeviceNotice {
  id: number;
  tone: 'success' | 'info' | 'warning';
  message: string;
  actionLabel?: string;
  actionDeviceId?: string;
}

export interface LiveMicState {
  active: boolean;
  selectedDeviceId: string;
  activeDeviceLabel: string;
  error: string | null;
  notice: AudioDeviceNotice | null;
  lastFrame: PitchDetectionResult | null;
}

interface AppStoreState {
  hydrated: boolean;
  activeTab: AppTab;
  settings: AppSettings;
  customTunings: TuningPreset[];
  memoryStats: Record<string, MemoryItemStats>;
  sessions: SessionSummary[];
  explore: ExploreState;
  drillConfig: DrillConfig;
  liveMic: LiveMicState;
  metronomeRunning: boolean;
  metronomeBeat: number;
  lastMetronomeAccent: boolean;
  /** 以下 UI 折叠与专注态仅当前会话生效，刷新自动恢复展开 */
  headerCollapsed: boolean;
  dockCollapsed: boolean;
  focusMode: boolean;
  focusOverrides: Record<string, boolean>;
  focusRestoreSnapshot: { headerCollapsed: boolean; dockCollapsed: boolean } | null;
  practicePhase: PracticePhase;
  activeTourPage: AppTab | null;
  tourExpandedCards: Record<string, true>;
  tourRestoreSnapshot: {
    focusMode: boolean;
    headerCollapsed: boolean;
    dockCollapsed: boolean;
  } | null;
  orientationHint: string | null;

  hydrate: () => Promise<void>;
  setActiveTab: (tab: AppTab) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setProficiencyLevel: (level: ProficiencyLevel, markOnboarded?: boolean) => void;
  getAllTunings: () => TuningPreset[];
  getCurrentTuning: () => TuningPreset;
  addCustomTuning: (tuning: TuningPreset) => void;
  removeCustomTuning: (id: string) => void;

  updateExplore: (patch: Partial<ExploreState>) => void;
  updateDrillConfig: (patch: Partial<DrillConfig>) => void;

  recordAttempt: (keys: string[], isCorrect: boolean, responseMs: number) => void;
  addSessionSummary: (summary: SessionSummary) => void;
  resetPracticeData: () => Promise<void>;
  applyImportedBackup: (rawJson: string) => void;
  getPersistedSnapshot: () => PersistedAppState;

  setLiveMic: (patch: Partial<LiveMicState>) => void;
  setMetronomeState: (running: boolean, beat?: number, isAccent?: boolean) => void;
  setCardCollapsed: (cardId: string, collapsed: boolean) => void;
  setHeaderCollapsed: (collapsed: boolean) => void;
  setDockCollapsed: (collapsed: boolean) => void;
  setFocusMode: (enabled: boolean) => void;
  setPracticePhase: (phase: PracticePhase) => void;
  startTour: (page: AppTab) => void;
  setTourExpandedCards: (cardIds: readonly string[]) => void;
  finishTour: (markCompleted?: boolean) => void;
  resetAllTours: () => void;
  setOrientationHint: (msg: string | null) => void;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  hydrated: false,
  activeTab: 'explore',
  settings: DEFAULT_SETTINGS,
  customTunings: [],
  memoryStats: {},
  sessions: [],
  explore: {
    rootId: 'C',
    scaleId: 'major',
    systemMode: 'full',
    selectedCagedShape: 'C',
    selectedNpsIndex: 1,
    labelMode: 'note-jianpu',
    overlayChordEnabled: false,
    overlayChordId: 'maj',
    overlayVoicingIndex: 0,
    selectedDiatonicDegree: null,
    diatonicChordMode: 'triad',
  },
  drillConfig: getDefaultDrillConfigForTier('beginner', 'click'),
  liveMic: {
    active: false,
    selectedDeviceId: '',
    activeDeviceLabel: '',
    error: null,
    notice: null,
    lastFrame: null,
  },
  metronomeRunning: false,
  metronomeBeat: -1,
  lastMetronomeAccent: false,
  headerCollapsed: false,
  dockCollapsed: false,
  focusMode: false,
  focusOverrides: {},
  focusRestoreSnapshot: null,
  practicePhase: 'setup',
  activeTourPage: null,
  tourExpandedCards: {},
  tourRestoreSnapshot: null,
  orientationHint: null,

  hydrate: async () => {
    const loaded = await loadPersistedState();
    setMasterVolume(loaded.settings.masterVolume);
    setMasterMuted(loaded.settings.muted);
    void setAudioOutputDevice(loaded.settings.preferredOutputDeviceId);
    const tier = loaded.settings.proficiencyLevel;
    const prevExplore = get().explore;
    const exploreClamp = getExploreDefaultsForTier(tier, prevExplore);
    set({
      hydrated: true,
      settings: loaded.settings,
      customTunings: loaded.customTunings,
      memoryStats: loaded.memoryStats,
      sessions: loaded.sessions,
      explore: { ...prevExplore, ...exploreClamp },
      drillConfig: getDefaultDrillConfigForTier(tier, get().drillConfig.inputMode),
    });
  },

  setActiveTab: (tab) =>
    set((state) => {
      if (state.activeTourPage && state.activeTourPage !== tab) {
        return {
          activeTab: tab,
          activeTourPage: null,
          tourExpandedCards: {},
          tourRestoreSnapshot: null,
        };
      }
      return { activeTab: tab };
    }),

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    if (patch.masterVolume !== undefined) setMasterVolume(patch.masterVolume);
    if (patch.muted !== undefined) setMasterMuted(patch.muted);
    if (patch.preferredOutputDeviceId !== undefined) {
      void setAudioOutputDevice(patch.preferredOutputDeviceId);
    }
    set({ settings: next });
    void saveSettings(next);
  },

  setProficiencyLevel: (level, markOnboarded = true) => {
    const prevSettings = get().settings;
    const nextSettings: AppSettings = {
      ...prevSettings,
      proficiencyLevel: level,
      hasCompletedOnboarding: markOnboarded ? true : prevSettings.hasCompletedOnboarding,
    };
    const prevExplore = get().explore;
    const exploreClamp = getExploreDefaultsForTier(level, prevExplore);
    const nextDrill = getDefaultDrillConfigForTier(level, get().drillConfig.inputMode);
    set({
      settings: nextSettings,
      explore: { ...prevExplore, ...exploreClamp },
      drillConfig: nextDrill,
    });
    void saveSettings(nextSettings);
  },

  getAllTunings: () => [...PRESET_TUNINGS, ...get().customTunings],

  getCurrentTuning: () => {
    const all = get().getAllTunings();
    return all.find((t) => t.id === get().settings.currentTuningId) ?? DEFAULT_TUNING;
  },

  addCustomTuning: (tuning) => {
    const next = [...get().customTunings.filter((t) => t.id !== tuning.id), tuning];
    set({ customTunings: next });
    void saveCustomTunings(next);
  },

  removeCustomTuning: (id) => {
    const next = get().customTunings.filter((t) => t.id !== id);
    const currentId = get().settings.currentTuningId;
    set({ customTunings: next });
    void saveCustomTunings(next);
    if (currentId === id) {
      get().updateSettings({ currentTuningId: 'standard' });
    }
  },

  updateExplore: (patch) =>
    set((state) => ({
      explore: { ...state.explore, ...patch },
    })),

  updateDrillConfig: (patch) =>
    set((state) => ({
      drillConfig: { ...state.drillConfig, ...patch },
    })),

  recordAttempt: (keys, isCorrect, responseMs) => {
    const now = Date.now();
    const nextMap = { ...get().memoryStats };
    for (const key of keys) {
      nextMap[key] = updateMemoryStats(nextMap[key], key, isCorrect, responseMs, now);
    }
    set({ memoryStats: nextMap });
    void saveMemoryStats(nextMap);
  },

  addSessionSummary: (summary) => {
    const next = [summary, ...get().sessions].slice(0, 100);
    set({ sessions: next });
    void saveSessions(next);
  },

  resetPracticeData: async () => {
    set({ memoryStats: {}, sessions: [] });
    await clearAllPracticeData();
  },

  applyImportedBackup: (rawJson) => {
    const imported = importBackupJson(rawJson);
    setMasterVolume(imported.settings.masterVolume);
    setMasterMuted(imported.settings.muted);
    void setAudioOutputDevice(imported.settings.preferredOutputDeviceId);
    set({
      memoryStats: imported.memoryStats,
      sessions: imported.sessions,
      settings: imported.settings,
      customTunings: imported.customTunings,
    });
    void Promise.all([
      saveMemoryStats(imported.memoryStats),
      saveSessions(imported.sessions),
      saveSettings(imported.settings),
      saveCustomTunings(imported.customTunings),
    ]);
  },

  getPersistedSnapshot: () => ({
    memoryStats: get().memoryStats,
    sessions: get().sessions,
    settings: get().settings,
    customTunings: get().customTunings,
  }),

  setLiveMic: (patch) =>
    set((state) => ({
      liveMic: { ...state.liveMic, ...patch },
    })),

  setMetronomeState: (running, beat, isAccent) =>
    set((state) => ({
      metronomeRunning: running,
      metronomeBeat: beat !== undefined ? beat : state.metronomeBeat,
      lastMetronomeAccent: isAccent !== undefined ? isAccent : state.lastMetronomeAccent,
    })),

  setCardCollapsed: (cardId, collapsed) => {
    if (get().focusMode) {
      set((state) => ({
        focusOverrides: { ...state.focusOverrides, [cardId]: collapsed },
      }));
      return;
    }
    const nextCards = { ...get().settings.collapsedCards, [cardId]: collapsed };
    get().updateSettings({ collapsedCards: nextCards });
  },

  setHeaderCollapsed: (collapsed) => set({ headerCollapsed: collapsed }),

  setDockCollapsed: (collapsed) => set({ dockCollapsed: collapsed }),

  setFocusMode: (enabled) => {
    const state = get();
    if (enabled) {
      if (state.focusMode) return;
      set({
        focusMode: true,
        focusRestoreSnapshot: {
          headerCollapsed: state.headerCollapsed,
          dockCollapsed: state.dockCollapsed,
        },
        headerCollapsed: true,
        dockCollapsed: true,
        focusOverrides: {},
      });
    } else {
      const snap = state.focusRestoreSnapshot;
      set({
        focusMode: false,
        headerCollapsed: snap?.headerCollapsed ?? false,
        dockCollapsed: snap?.dockCollapsed ?? false,
        focusOverrides: {},
        focusRestoreSnapshot: null,
      });
    }
  },

  setPracticePhase: (phase) => set({ practicePhase: phase }),

  startTour: (page) => {
    const state = get();
    const snapshot =
      state.tourRestoreSnapshot ?? {
        focusMode: state.focusMode,
        headerCollapsed: state.headerCollapsed,
        dockCollapsed: state.dockCollapsed,
      };
    set({
      focusMode: false,
      focusOverrides: {},
      focusRestoreSnapshot: null,
      headerCollapsed: false,
      dockCollapsed: false,
      activeTourPage: page,
      tourExpandedCards: {},
      tourRestoreSnapshot: snapshot,
    });
  },

  setTourExpandedCards: (cardIds) => {
    const next: Record<string, true> = {};
    for (const id of cardIds) {
      next[id] = true;
    }
    set({ tourExpandedCards: next });
  },

  finishTour: (markCompleted = true) => {
    const state = get();
    const page = state.activeTourPage;
    const snap = state.tourRestoreSnapshot;
    if (markCompleted && page) {
      get().updateSettings({
        completedTours: {
          ...get().settings.completedTours,
          [page]: true,
        },
      });
    }
    if (snap?.focusMode) {
      set({
        activeTourPage: null,
        tourExpandedCards: {},
        tourRestoreSnapshot: null,
      });
      get().setFocusMode(true);
      return;
    }
    set({
      activeTourPage: null,
      tourExpandedCards: {},
      tourRestoreSnapshot: null,
      headerCollapsed: snap?.headerCollapsed ?? false,
      dockCollapsed: snap?.dockCollapsed ?? false,
    });
  },

  resetAllTours: () => {
    get().updateSettings({
      completedTours: {
        explore: false,
        practice: false,
        analytics: false,
      },
    });
  },

  setOrientationHint: (msg) => set({ orientationHint: msg }),
}));
