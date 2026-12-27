type AudioContextWithSink = AudioContext & {
  sinkId?: string;
  setSinkId?: (sinkId: string) => Promise<void>;
};

let sharedCtx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;
let compressorNode: DynamicsCompressorNode | null = null;
let currentVolume = 0.72;
let isMuted = false;
let currentOutputDeviceId = '';

export function supportsAudioOutputSelection(): boolean {
  if (typeof AudioContext === 'undefined') return false;
  return typeof (AudioContext.prototype as AudioContextWithSink).setSinkId === 'function';
}

export function getAudioOutputDeviceId(): string {
  return currentOutputDeviceId;
}

export async function setAudioOutputDevice(sinkId: string): Promise<{
  ok: boolean;
  fellBackToDefault: boolean;
  error?: string;
}> {
  currentOutputDeviceId = sinkId;
  if (!sharedCtx) {
    return { ok: true, fellBackToDefault: false };
  }
  const sinkCtx = sharedCtx as AudioContextWithSink;
  if (typeof sinkCtx.setSinkId !== 'function') {
    return { ok: true, fellBackToDefault: false };
  }
  try {
    await sinkCtx.setSinkId(sinkId);
    return { ok: true, fellBackToDefault: false };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotFoundError' && sinkId !== '') {
      currentOutputDeviceId = '';
      try {
        await sinkCtx.setSinkId('');
      } catch {
        // 忽略回落异常
      }
      return { ok: true, fellBackToDefault: true };
    }
    return {
      ok: false,
      fellBackToDefault: false,
      error: err instanceof Error ? err.message : '无法切换播放输出设备',
    };
  }
}

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!sharedCtx) {
    sharedCtx = new Ctx();
    compressorNode = sharedCtx.createDynamicsCompressor();
    compressorNode.threshold.value = -14;
    compressorNode.knee.value = 18;
    compressorNode.ratio.value = 6;
    compressorNode.attack.value = 0.003;
    compressorNode.release.value = 0.12;

    masterGainNode = sharedCtx.createGain();
    masterGainNode.gain.value = isMuted ? 0 : currentVolume;

    compressorNode.connect(masterGainNode);
    masterGainNode.connect(sharedCtx.destination);

    if (currentOutputDeviceId !== '') {
      const sinkCtx = sharedCtx as AudioContextWithSink;
      if (typeof sinkCtx.setSinkId === 'function') {
        void sinkCtx.setSinkId(currentOutputDeviceId).catch(() => {
          currentOutputDeviceId = '';
        });
      }
    }
  }
  return sharedCtx;
}

export async function ensureAudioContext(): Promise<AudioContext | null> {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return null;
    }
  }
  return ctx;
}

export function getMasterInputNode(): AudioNode | null {
  getAudioContext();
  return compressorNode;
}

export function setMasterVolume(volume: number): void {
  currentVolume = Math.max(0, Math.min(1, volume));
  if (masterGainNode && sharedCtx) {
    masterGainNode.gain.setTargetAtTime(isMuted ? 0 : currentVolume, sharedCtx.currentTime, 0.015);
  }
}

export function setMasterMuted(muted: boolean): void {
  isMuted = muted;
  if (masterGainNode && sharedCtx) {
    masterGainNode.gain.setTargetAtTime(isMuted ? 0 : currentVolume, sharedCtx.currentTime, 0.015);
  }
}

export function getMasterAudioState(): { volume: number; muted: boolean } {
  return { volume: currentVolume, muted: isMuted };
}
