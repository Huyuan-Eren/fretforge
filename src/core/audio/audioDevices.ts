export interface AudioDeviceInfo {
  deviceId: string;
  groupId: string;
  kind: 'audioinput' | 'audiooutput';
  label: string;
}

export interface AudioDeviceSnapshot {
  inputs: AudioDeviceInfo[];
  outputs: AudioDeviceInfo[];
  rawInputCount: number;
  rawOutputCount: number;
  defaultInputLabel: string;
  defaultOutputLabel: string;
  defaultInputGroupId: string;
  defaultOutputGroupId: string;
}

export interface AudioDeviceDiff {
  addedInputs: AudioDeviceInfo[];
  removedInputs: AudioDeviceInfo[];
  addedOutputs: AudioDeviceInfo[];
  removedOutputs: AudioDeviceInfo[];
  defaultInputChanged: boolean;
  defaultOutputChanged: boolean;
  ungrantedInputAdded: boolean;
  ungrantedOutputAdded: boolean;
  isPermissionUnlock: boolean;
}

export type MicPermissionState = 'granted' | 'prompt' | 'denied' | 'unknown';

export interface AudioNoticePayload {
  tone: 'success' | 'info' | 'warning';
  message: string;
  actionLabel?: string;
  actionDeviceId?: string;
}

export interface DeviceChangePlan {
  nextInputId: string;
  inputAction: 'none' | 'start' | 'restart' | 'stop' | 'prompt-start';
  nextOutputId: string;
  outputChanged: boolean;
  notice: AudioNoticePayload | null;
}

export interface DeviceChangeDecisionState {
  micActive: boolean;
  selectedInputId: string;
  selectedOutputId: string;
  autoSwitchNewMic: boolean;
  autoStartMicOnPlug: boolean;
  lockMicDevice: boolean;
  micPermission: MicPermissionState;
  hasUserGesture: boolean;
  nextSnapshot: AudioDeviceSnapshot;
}

export const EMPTY_AUDIO_DEVICE_SNAPSHOT: AudioDeviceSnapshot = {
  inputs: [],
  outputs: [],
  rawInputCount: 0,
  rawOutputCount: 0,
  defaultInputLabel: '',
  defaultOutputLabel: '',
  defaultInputGroupId: '',
  defaultOutputGroupId: '',
};

const HEADSET_KEYWORD_RE =
  /headset|headphone|earphone|usb|type-c|c-media|dac|audio interface|耳机|耳麦|声卡/i;

function isVirtualDeviceId(id: string): boolean {
  return id === '' || id === 'default' || id === 'communications';
}

export function stripDefaultPrefix(label: string): string {
  return label.replace(/^(默认|Default|Communications|通信)\s*[-–—:]\s*/i, '').trim();
}

export function buildAudioDeviceSnapshot(
  rawDevices: ReadonlyArray<Pick<MediaDeviceInfo, 'deviceId' | 'groupId' | 'kind' | 'label'>>,
): AudioDeviceSnapshot {
  let rawInputCount = 0;
  let rawOutputCount = 0;
  let defaultInputLabel = '';
  let defaultOutputLabel = '';
  let defaultInputGroupId = '';
  let defaultOutputGroupId = '';

  const inputs: AudioDeviceInfo[] = [];
  const outputs: AudioDeviceInfo[] = [];
  const seenInputs = new Set<string>();
  const seenOutputs = new Set<string>();

  for (const d of rawDevices) {
    if (d.kind === 'audioinput') {
      rawInputCount += 1;
      if (d.deviceId === 'default') {
        defaultInputLabel = stripDefaultPrefix(d.label || '');
        defaultInputGroupId = d.groupId || '';
        continue;
      }
      if (isVirtualDeviceId(d.deviceId) || seenInputs.has(d.deviceId)) continue;
      seenInputs.add(d.deviceId);
      inputs.push({
        deviceId: d.deviceId,
        groupId: d.groupId || '',
        kind: 'audioinput',
        label: stripDefaultPrefix(d.label || '') || `音频输入设备 ${inputs.length + 1}`,
      });
    } else if (d.kind === 'audiooutput') {
      rawOutputCount += 1;
      if (d.deviceId === 'default') {
        defaultOutputLabel = stripDefaultPrefix(d.label || '');
        defaultOutputGroupId = d.groupId || '';
        continue;
      }
      if (isVirtualDeviceId(d.deviceId) || seenOutputs.has(d.deviceId)) continue;
      seenOutputs.add(d.deviceId);
      outputs.push({
        deviceId: d.deviceId,
        groupId: d.groupId || '',
        kind: 'audiooutput',
        label: stripDefaultPrefix(d.label || '') || `音频输出设备 ${outputs.length + 1}`,
      });
    }
  }

  return {
    inputs,
    outputs,
    rawInputCount,
    rawOutputCount,
    defaultInputLabel,
    defaultOutputLabel,
    defaultInputGroupId,
    defaultOutputGroupId,
  };
}

export async function enumerateAudioDevices(): Promise<AudioDeviceSnapshot> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return EMPTY_AUDIO_DEVICE_SNAPSHOT;
  }
  try {
    const raw = await navigator.mediaDevices.enumerateDevices();
    return buildAudioDeviceSnapshot(raw);
  } catch {
    return EMPTY_AUDIO_DEVICE_SNAPSHOT;
  }
}

export async function queryMicPermissionState(): Promise<MicPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export function diffAudioDeviceSnapshots(
  prev: AudioDeviceSnapshot,
  next: AudioDeviceSnapshot,
): AudioDeviceDiff {
  const isPermissionUnlock =
    prev.inputs.length === 0 &&
    prev.rawInputCount > 0 &&
    next.inputs.length > 0 &&
    next.rawInputCount === prev.rawInputCount;

  if (isPermissionUnlock) {
    return {
      addedInputs: [],
      removedInputs: [],
      addedOutputs: [],
      removedOutputs: [],
      defaultInputChanged: false,
      defaultOutputChanged: false,
      ungrantedInputAdded: false,
      ungrantedOutputAdded: false,
      isPermissionUnlock: true,
    };
  }

  const prevInIds = new Set(prev.inputs.map((d) => d.deviceId));
  const nextInIds = new Set(next.inputs.map((d) => d.deviceId));
  const prevOutIds = new Set(prev.outputs.map((d) => d.deviceId));
  const nextOutIds = new Set(next.outputs.map((d) => d.deviceId));

  const addedInputs = next.inputs.filter((d) => !prevInIds.has(d.deviceId));
  const removedInputs = prev.inputs.filter((d) => !nextInIds.has(d.deviceId));
  const addedOutputs = next.outputs.filter((d) => !prevOutIds.has(d.deviceId));
  const removedOutputs = prev.outputs.filter((d) => !nextOutIds.has(d.deviceId));

  const defaultInputChanged =
    (prev.defaultInputLabel !== '' &&
      next.defaultInputLabel !== '' &&
      prev.defaultInputLabel !== next.defaultInputLabel) ||
    (prev.defaultInputGroupId !== '' &&
      next.defaultInputGroupId !== '' &&
      prev.defaultInputGroupId !== next.defaultInputGroupId);

  const defaultOutputChanged =
    (prev.defaultOutputLabel !== '' &&
      next.defaultOutputLabel !== '' &&
      prev.defaultOutputLabel !== next.defaultOutputLabel) ||
    (prev.defaultOutputGroupId !== '' &&
      next.defaultOutputGroupId !== '' &&
      prev.defaultOutputGroupId !== next.defaultOutputGroupId);

  const ungrantedInputAdded = addedInputs.length === 0 && next.rawInputCount > prev.rawInputCount;
  const ungrantedOutputAdded =
    addedOutputs.length === 0 && next.rawOutputCount > prev.rawOutputCount;

  return {
    addedInputs,
    removedInputs,
    addedOutputs,
    removedOutputs,
    defaultInputChanged,
    defaultOutputChanged,
    ungrantedInputAdded,
    ungrantedOutputAdded,
    isPermissionUnlock: false,
  };
}

export function pickPreferredNewInput(addedInputs: AudioDeviceInfo[]): AudioDeviceInfo | null {
  if (addedInputs.length === 0) return null;
  return addedInputs.find((d) => HEADSET_KEYWORD_RE.test(d.label)) ?? addedInputs[0];
}

export function decideDeviceChangePlan(
  diff: AudioDeviceDiff,
  state: DeviceChangeDecisionState,
): DeviceChangePlan {
  let nextInputId = state.selectedInputId;
  let inputAction: DeviceChangePlan['inputAction'] = 'none';
  let nextOutputId = state.selectedOutputId;
  let outputChanged = false;
  let notice: AudioNoticePayload | null = null;

  const outputRemoved =
    state.selectedOutputId !== '' &&
    diff.removedOutputs.some((o) => o.deviceId === state.selectedOutputId);

  if (outputRemoved) {
    nextOutputId = '';
    outputChanged = true;
  }

  const inputRemoved =
    state.selectedInputId !== '' &&
    diff.removedInputs.some((d) => d.deviceId === state.selectedInputId);

  if (inputRemoved) {
    nextInputId = '';
    if (state.micActive) {
      if (state.nextSnapshot.rawInputCount > 0) {
        inputAction = 'restart';
        notice = {
          tone: 'warning',
          message: '耳机/外接麦已拔出，收音已自动回落至系统默认麦克风',
        };
      } else {
        inputAction = 'stop';
        notice = {
          tone: 'warning',
          message: '当前麦克风已拔出且无可用输入，收音已暂停',
        };
      }
    } else {
      notice = {
        tone: 'info',
        message: '先前选定的麦克风已拔出，已重置为系统默认输入',
      };
    }
  } else if (diff.addedInputs.length > 0) {
    const target = pickPreferredNewInput(diff.addedInputs)!;
    if (state.lockMicDevice) {
      notice = {
        tone: 'info',
        message: `检测到新设备「${target.label}」，已锁定当前收音设备未自动抢占`,
      };
    } else if (!state.autoSwitchNewMic) {
      notice = {
        tone: 'info',
        message: `检测到新收音设备「${target.label}」（自动切换已关闭，可在音频设备中手动选择）`,
      };
    } else {
      nextInputId = target.deviceId;
      if (state.micActive) {
        inputAction = 'restart';
        notice = {
          tone: 'success',
          message: `已自动切换收音设备：${target.label}`,
        };
      } else if (
        state.autoStartMicOnPlug &&
        state.micPermission === 'granted' &&
        state.hasUserGesture
      ) {
        inputAction = 'start';
        notice = {
          tone: 'success',
          message: `检测到新耳机麦，已自动开启收音：${target.label}`,
        };
      } else if (state.autoStartMicOnPlug) {
        inputAction = 'prompt-start';
        notice = {
          tone: 'info',
          message: `检测到新收音设备「${target.label}」，点击一键开启持琴收音`,
          actionLabel: '一键开启收音',
          actionDeviceId: target.deviceId,
        };
      } else {
        notice = {
          tone: 'info',
          message: `已识别新收音设备「${target.label}」（自动开麦已关闭）`,
        };
      }
    }
  } else if (
    diff.ungrantedInputAdded &&
    !state.lockMicDevice &&
    state.autoSwitchNewMic &&
    !state.micActive &&
    state.autoStartMicOnPlug
  ) {
    inputAction = 'prompt-start';
    notice = {
      tone: 'info',
      message: '检测到新音频输入设备接入，点击授权并开启持琴收音',
      actionLabel: '授权并开启收音',
    };
  } else if (
    state.micActive &&
    state.selectedInputId === '' &&
    diff.defaultInputChanged &&
    !state.lockMicDevice
  ) {
    inputAction = 'restart';
    const labelSuffix = state.nextSnapshot.defaultInputLabel
      ? `：${state.nextSnapshot.defaultInputLabel}`
      : '';
    notice = {
      tone: 'success',
      message: `系统默认麦克风已变更，已自动热切换至${labelSuffix}`,
    };
  } else if (
    diff.addedInputs.length === 0 &&
    !diff.ungrantedInputAdded &&
    (diff.addedOutputs.length > 0 || diff.ungrantedOutputAdded || diff.defaultOutputChanged)
  ) {
    const outLabel = diff.addedOutputs[0]?.label || state.nextSnapshot.defaultOutputLabel;
    notice = {
      tone: 'info',
      message: `检测到新耳机输出${outLabel ? `「${outLabel}」` : ''}，未发现独立新麦；收音沿用当前设备（若为 3.5mm 复合口带麦耳机，系统已在底层自动切麦）`,
    };
  }

  if (!notice && outputChanged) {
    notice = {
      tone: 'warning',
      message: '原指定的播放输出设备已拔出，已自动回落至系统默认外放',
    };
  }

  return {
    nextInputId,
    inputAction,
    nextOutputId,
    outputChanged,
    notice,
  };
}

export function subscribeAudioDeviceChanges(
  onChange: () => void,
  debounceMs = 300,
): () => void {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) {
    return () => undefined;
  }

  let timer: number | null = null;
  const handler = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onChange();
    }, debounceMs);
  };

  navigator.mediaDevices.addEventListener('devicechange', handler);
  return () => {
    navigator.mediaDevices.removeEventListener('devicechange', handler);
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };
}
