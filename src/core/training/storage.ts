import { isValidProficiencyLevel } from '../music/proficiency';
import type { TuningPreset } from '../music/types';
import {
  DEFAULT_COMPLETED_TOURS,
  DEFAULT_SETTINGS,
  type AppSettings,
  type BackupPayload,
  type CompletedTours,
  type MemoryItemStats,
  type SessionSummary,
} from './types';

const DB_NAME = 'fretforge-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const LS_FALLBACK_KEY = 'fretforge-fallback-store';

export interface PersistedAppState {
  memoryStats: Record<string, MemoryItemStats>;
  sessions: SessionSummary[];
  settings: AppSettings;
  customTunings: TuningPreset[];
}

export const EMPTY_PERSISTED_STATE: PersistedAppState = {
  memoryStats: {},
  sessions: [],
  settings: DEFAULT_SETTINGS,
  customTunings: [],
};

function canUseIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  if (!canUseIndexedDB()) {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (!raw) return undefined;
      const obj = JSON.parse(raw) as Record<string, unknown>;
      return obj[key] as T | undefined;
    } catch {
      return undefined;
    }
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  if (!canUseIndexedDB()) {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      const obj = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      obj[key] = value;
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(obj));
    } catch {
      // 忽略配额限制
    }
    return;
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function normalizeLoadedSettings(
  raw: Partial<AppSettings> | undefined,
  memoryStats: Record<string, MemoryItemStats>,
  sessions: SessionSummary[],
): AppSettings {
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
  merged.proficiencyLevel = isValidProficiencyLevel(raw?.proficiencyLevel)
    ? raw.proficiencyLevel
    : DEFAULT_SETTINGS.proficiencyLevel;
  merged.colorTheme = raw?.colorTheme === 'light' ? 'light' : 'dark';
  merged.fontScale = raw?.fontScale === 'large' ? 'large' : 'standard';
  merged.autoSwitchNewMic =
    typeof raw?.autoSwitchNewMic === 'boolean'
      ? raw.autoSwitchNewMic
      : DEFAULT_SETTINGS.autoSwitchNewMic;
  merged.autoStartMicOnPlug =
    typeof raw?.autoStartMicOnPlug === 'boolean'
      ? raw.autoStartMicOnPlug
      : DEFAULT_SETTINGS.autoStartMicOnPlug;
  merged.lockMicDevice =
    typeof raw?.lockMicDevice === 'boolean' ? raw.lockMicDevice : DEFAULT_SETTINGS.lockMicDevice;
  merged.preferredOutputDeviceId =
    typeof raw?.preferredOutputDeviceId === 'string'
      ? raw.preferredOutputDeviceId
      : DEFAULT_SETTINGS.preferredOutputDeviceId;
  merged.mobileOrientation =
    raw?.mobileOrientation === 'portrait' || raw?.mobileOrientation === 'landscape'
      ? raw.mobileOrientation
      : 'auto';
  const safeCollapsed: Record<string, boolean> = {};
  if (raw?.collapsedCards && typeof raw.collapsedCards === 'object' && !Array.isArray(raw.collapsedCards)) {
    for (const [k, v] of Object.entries(raw.collapsedCards)) {
      if (typeof v === 'boolean') safeCollapsed[k] = v;
    }
  }
  merged.collapsedCards = safeCollapsed;

  const hasLegacyProgress = Object.keys(memoryStats).length > 0 || sessions.length > 0;
  if (raw?.hasCompletedOnboarding === undefined && hasLegacyProgress) {
    merged.hasCompletedOnboarding = true;
  } else {
    merged.hasCompletedOnboarding = Boolean(raw?.hasCompletedOnboarding);
  }

  if (raw?.completedTours && typeof raw.completedTours === 'object' && !Array.isArray(raw.completedTours)) {
    const ct = raw.completedTours as Partial<Record<keyof CompletedTours, unknown>>;
    merged.completedTours = {
      explore: typeof ct.explore === 'boolean' ? ct.explore : false,
      practice: typeof ct.practice === 'boolean' ? ct.practice : false,
      analytics: typeof ct.analytics === 'boolean' ? ct.analytics : false,
    };
  } else if (hasLegacyProgress || merged.hasCompletedOnboarding) {
    merged.completedTours = { explore: true, practice: true, analytics: true };
  } else {
    merged.completedTours = { ...DEFAULT_COMPLETED_TOURS };
  }
  return merged;
}

export async function loadPersistedState(): Promise<PersistedAppState> {
  try {
    const [memoryStats, sessions, settings, customTunings] = await Promise.all([
      idbGet<Record<string, MemoryItemStats>>('memoryStats'),
      idbGet<SessionSummary[]>('sessions'),
      idbGet<Partial<AppSettings>>('settings'),
      idbGet<TuningPreset[]>('customTunings'),
    ]);
    const safeStats = memoryStats ?? {};
    const safeSessions = Array.isArray(sessions) ? sessions : [];
    return {
      memoryStats: safeStats,
      sessions: safeSessions,
      settings: normalizeLoadedSettings(settings, safeStats, safeSessions),
      customTunings: Array.isArray(customTunings) ? customTunings : [],
    };
  } catch {
    return { ...EMPTY_PERSISTED_STATE };
  }
}

export async function saveMemoryStats(memoryStats: Record<string, MemoryItemStats>): Promise<void> {
  await idbSet('memoryStats', memoryStats);
}

export async function saveSessions(sessions: SessionSummary[]): Promise<void> {
  await idbSet('sessions', sessions.slice(0, 100));
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await idbSet('settings', settings);
}

export async function saveCustomTunings(customTunings: TuningPreset[]): Promise<void> {
  await idbSet('customTunings', customTunings);
}

export async function clearAllPracticeData(): Promise<void> {
  await Promise.all([idbSet('memoryStats', {}), idbSet('sessions', [])]);
}

export function exportBackupJson(state: PersistedAppState): string {
  const payload: BackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    memoryStats: state.memoryStats,
    sessions: state.sessions,
    settings: state.settings,
    customTunings: state.customTunings,
  };
  return JSON.stringify(payload, null, 2);
}

export function importBackupJson(rawJson: string): PersistedAppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('JSON 解析失败，请确认备份文件格式完整。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份数据结构无效。');
  }

  const record = parsed as Partial<BackupPayload>;
  if (record.schemaVersion !== 1) {
    throw new Error('不支持的备份版本（仅支持 schemaVersion: 1）。');
  }
  if (!record.memoryStats || typeof record.memoryStats !== 'object' || Array.isArray(record.memoryStats)) {
    throw new Error('备份缺少有效的 memoryStats 字段。');
  }

  const sessions = Array.isArray(record.sessions) ? record.sessions : [];
  const customTunings = Array.isArray(record.customTunings) ? record.customTunings : [];
  const settings = normalizeLoadedSettings(
    record.settings && typeof record.settings === 'object' ? record.settings : undefined,
    record.memoryStats,
    sessions,
  );

  return {
    memoryStats: record.memoryStats,
    sessions,
    settings,
    customTunings,
  };
}
