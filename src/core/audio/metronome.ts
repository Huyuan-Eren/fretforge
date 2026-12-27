import { ensureAudioContext, getMasterInputNode } from './audioContext';

export type TimeSignatureBeats = 3 | 4 | 6;

export interface MetronomeBeatCallback {
  (beatIndex: number, isAccent: boolean): void;
}

/**
 * 基于 Web Audio Lookahead 机制的高精度节拍器（25ms 调度轮询 + 100ms 提前入队）。
 */
export class MetronomeEngine {
  private isRunning = false;
  private bpm = 80;
  private beatsPerBar: TimeSignatureBeats = 4;
  private currentBeat = 0;
  private nextNoteTime = 0;
  private schedulerId: number | null = null;
  private uiTimers: number[] = [];
  private onBeat?: MetronomeBeatCallback;

  constructor(options?: {
    bpm?: number;
    beatsPerBar?: TimeSignatureBeats;
    onBeat?: MetronomeBeatCallback;
  }) {
    if (options?.bpm) this.bpm = Math.max(40, Math.min(200, options.bpm));
    if (options?.beatsPerBar) this.beatsPerBar = options.beatsPerBar;
    this.onBeat = options?.onBeat;
  }

  setOnBeat(cb?: MetronomeBeatCallback): void {
    this.onBeat = cb;
  }

  setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(200, Math.round(bpm)));
  }

  setBeatsPerBar(beats: TimeSignatureBeats): void {
    this.beatsPerBar = beats;
    this.currentBeat = 0;
  }

  getState(): { isRunning: boolean; bpm: number; beatsPerBar: TimeSignatureBeats } {
    return { isRunning: this.isRunning, bpm: this.bpm, beatsPerBar: this.beatsPerBar };
  }

  async start(): Promise<void> {
    if (this.isRunning) return;
    const ctx = await ensureAudioContext();
    if (!ctx) return;

    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.05;

    this.schedulerId = window.setInterval(() => {
      this.scheduleAhead(ctx);
    }, 25);
  }

  stop(): void {
    this.isRunning = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    while (this.uiTimers.length > 0) {
      const id = this.uiTimers.pop();
      if (id !== undefined) window.clearTimeout(id);
    }
  }

  private scheduleAhead(ctx: AudioContext): void {
    const lookaheadSec = 0.1;
    while (this.nextNoteTime < ctx.currentTime + lookaheadSec) {
      const beatIndex = this.currentBeat;
      const isAccent = beatIndex === 0;
      this.scheduleClick(ctx, this.nextNoteTime, isAccent);

      const delayMs = Math.max(0, (this.nextNoteTime - ctx.currentTime) * 1000);
      const timerId = window.setTimeout(() => {
        if (this.isRunning) this.onBeat?.(beatIndex, isAccent);
      }, delayMs);
      this.uiTimers.push(timerId);
      if (this.uiTimers.length > 16) this.uiTimers.shift();

      const secondsPerBeat = 60 / this.bpm;
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % this.beatsPerBar;
    }
  }

  private scheduleClick(ctx: AudioContext, time: number, isAccent: boolean): void {
    const masterIn = getMasterInputNode();
    if (!masterIn) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 1320 : 880, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(isAccent ? 0.28 : 0.16, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    osc.connect(gain);
    gain.connect(masterIn);
    osc.start(time);
    osc.stop(time + 0.05);
  }
}
