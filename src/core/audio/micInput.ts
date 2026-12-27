import {
  detectPitchYIN,
  PitchStabilizer,
  type PitchDetectionResult,
  type StabilizedNoteEvent,
} from './yinPitch';

export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
}

export interface MicMonitorCallbacks {
  onFrame: (result: PitchDetectionResult) => void;
  onStableNote: (event: StabilizedNoteEvent) => void;
  onError: (message: string) => void;
  onTrackEnded?: () => void;
}

export interface MicStartResult {
  ok: boolean;
  activeDeviceId: string;
  activeLabel: string;
  fellBackToDefault: boolean;
  suspended: boolean;
}

export async function listAudioInputs(): Promise<AudioInputDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `音频输入设备 ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * 持琴麦克风/声卡实时监测管线。
 * 强制禁用 echoCancellation / noiseSuppression / autoGainControl，
 * 避免浏览器语音降噪算法截断吉他延音与基频。
 */
export class MicPitchMonitor {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(4096 * 4));
  private rafId: number | null = null;
  private noiseGate = 0.015;
  private readonly stabilizer = new PitchStabilizer();
  private running = false;
  private startToken = 0;

  setNoiseGate(gate: number): void {
    this.noiseGate = Math.max(0.002, Math.min(0.15, gate));
  }

  getNoiseGate(): number {
    return this.noiseGate;
  }

  isActive(): boolean {
    return this.running;
  }

  async start(
    deviceId: string | undefined,
    callbacks: MicMonitorCallbacks,
  ): Promise<MicStartResult> {
    this.stop();
    const token = ++this.startToken;

    const failResult = (fellBackToDefault = false, suspended = false): MicStartResult => ({
      ok: false,
      activeDeviceId: '',
      activeLabel: '',
      fellBackToDefault,
      suspended,
    });

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      callbacks.onError('当前浏览器不支持麦克风音频采集，请使用最新版 Chrome/Edge/Safari。');
      return failResult();
    }

    let fellBackToDefault = false;

    try {
      const baseConstraints: MediaTrackConstraints = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId
            ? { ...baseConstraints, deviceId: { exact: deviceId } }
            : baseConstraints,
        });
      } catch (innerErr) {
        const innerName = innerErr instanceof Error ? innerErr.name : '';
        if (deviceId && (innerName === 'OverconstrainedError' || innerName === 'NotFoundError')) {
          fellBackToDefault = true;
          stream = await navigator.mediaDevices.getUserMedia({ audio: baseConstraints });
        } else {
          throw innerErr;
        }
      }

      if (token !== this.startToken) {
        stream.getTracks().forEach((t) => t.stop());
        return failResult(fellBackToDefault);
      }

      this.stream = stream;
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        callbacks.onError('当前环境不支持 Web Audio API。');
        this.stop();
        return failResult(fellBackToDefault);
      }

      this.ctx = new Ctx();
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // 交由下方 state 判定
        }
      }

      if (token !== this.startToken) {
        stream.getTracks().forEach((t) => t.stop());
        return failResult(fellBackToDefault);
      }

      if (this.ctx.state === 'suspended') {
        this.stop();
        return failResult(fellBackToDefault, true);
      }

      const audioTrack = this.stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (this.running && token === this.startToken) {
            this.stop();
            callbacks.onTrackEnded?.();
          }
        };
      }

      const source = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 4096;
      this.analyser.smoothingTimeConstant = 0;
      source.connect(this.analyser);

      this.buffer = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
      this.stabilizer.reset();
      this.running = true;

      const tick = () => {
        if (!this.running || !this.analyser || !this.ctx || token !== this.startToken) return;
        this.analyser.getFloatTimeDomainData(this.buffer);
        const result = detectPitchYIN(this.buffer, this.ctx.sampleRate, {
          noiseGate: this.noiseGate,
        });
        callbacks.onFrame(result);
        const stable = this.stabilizer.push(result, performance.now());
        if (stable) {
          callbacks.onStableNote(stable);
        }
        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);

      const trackSettings = audioTrack?.getSettings?.();
      return {
        ok: true,
        activeDeviceId: fellBackToDefault ? '' : trackSettings?.deviceId || deviceId || '',
        activeLabel: audioTrack?.label || '系统默认麦克风',
        fellBackToDefault,
        suspended: false,
      };
    } catch (err) {
      if (token !== this.startToken) {
        return failResult(fellBackToDefault);
      }
      this.stop();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        callbacks.onError('麦克风权限被拒绝。请在浏览器地址栏允许访问麦克风，或切换至「无琴点击」模式。');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        callbacks.onError('未检测到可用的麦克风或声卡输入设备。请接入设备后重试。');
      } else {
        callbacks.onError(`音频输入启动失败：${err instanceof Error ? err.message : '未知错误'}`);
      }
      return failResult(fellBackToDefault);
    }
  }

  stop(): void {
    this.startToken += 1;
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.analyser = null;
    this.stabilizer.reset();
  }
}
