import { freqToMidiFloat } from '../music/notes';

export interface PitchDetectionOptions {
  minFreq?: number;
  maxFreq?: number;
  threshold?: number;
  noiseGate?: number;
}

export interface PitchDetectionResult {
  detected: boolean;
  frequency: number;
  midi: number;
  midiFloat: number;
  cents: number;
  clarity: number;
  rms: number;
}

const EMPTY_RESULT = (rms: number): PitchDetectionResult => ({
  detected: false,
  frequency: 0,
  midi: 0,
  midiFloat: 0,
  cents: 0,
  clarity: 0,
  rms,
});

/**
 * 纯 TypeScript 实现的 YIN 音高检测算法（CMNDF + 抛物线亚采样插值）。
 * 限定在吉他有效基频范围 65–1400 Hz（屏蔽 50/60 Hz 交流声与高频拨片杂音）。
 */
export function detectPitchYIN(
  samples: Float32Array,
  sampleRate: number,
  options: PitchDetectionOptions = {},
): PitchDetectionResult {
  const minFreq = options.minFreq ?? 65;
  const maxFreq = options.maxFreq ?? 1400;
  const threshold = options.threshold ?? 0.15;
  const noiseGate = options.noiseGate ?? 0.015;

  const length = samples.length;
  if (length < 64 || sampleRate <= 0) return EMPTY_RESULT(0);

  // 计算 RMS 能量并做噪声门限过滤
  let sumSq = 0;
  for (let i = 0; i < length; i++) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / length);
  if (rms < noiseGate) {
    return EMPTY_RESULT(rms);
  }

  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(Math.floor(length / 2) - 1, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau + 2) return EMPTY_RESULT(rms);

  const windowSize = length - maxTau;
  const diff = new Float32Array(maxTau + 1);
  const cmndf = new Float32Array(maxTau + 1);

  // Step 1: 差函数 d(tau)
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < windowSize; i++) {
      const delta = samples[i] - samples[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Step 2: 累积均值归一化差函数 d'(tau)
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Step 3: 寻找首个低于阈值的局部极小值（避免八度误判）
  let tauEstimate = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 < maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // 若无低于主阈值的极小值，退化为寻找局部全局最小（需满足 clarity >= 0.78）
  if (tauEstimate === -1) {
    let bestVal = 1;
    let bestTau = -1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (bestTau === -1 || bestVal > 0.22) {
      return EMPTY_RESULT(rms);
    }
    tauEstimate = bestTau;
  }

  // Step 4: 抛物线插值获取亚采样精度周期
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-12) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  if (betterTau <= 0) return EMPTY_RESULT(rms);

  const frequency = sampleRate / betterTau;
  if (frequency < minFreq || frequency > maxFreq) return EMPTY_RESULT(rms);

  const midiFloat = freqToMidiFloat(frequency);
  const midi = Math.round(midiFloat);
  const cents = (midiFloat - midi) * 100;
  const clarity = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));

  return {
    detected: true,
    frequency,
    midi,
    midiFloat,
    cents,
    clarity,
    rms,
  };
}

export interface StabilizerOptions {
  stabilityMs?: number;
  centsTolerance?: number;
  minClarity?: number;
  retriggerSilenceMs?: number;
  retriggerCooldownMs?: number;
}

export interface StabilizedNoteEvent {
  midi: number;
  frequency: number;
  cents: number;
  clarity: number;
  rms: number;
  timestampMs: number;
}

/**
 * 音高稳定防抖锁音状态机：
 * - 连续满足稳定时长（默认 85ms）、clarity 与 cents 容差后触发一次有效音符事件。
 * - 支持静音间隙（>= 40ms）或拨弦瞬态能量骤增（rms 跃升 > 1.8x）后的同音连弹再触发。
 */
export class PitchStabilizer {
  private readonly stabilityMs: number;
  private readonly centsTolerance: number;
  private readonly minClarity: number;
  private readonly retriggerSilenceMs: number;
  private readonly retriggerCooldownMs: number;

  private candidateMidi: number | null = null;
  private candidateStartMs = 0;
  private lastLockedMidi: number | null = null;
  private lastLockedMs = 0;
  private silenceStartMs: number | null = null;
  private prevRms = 0;

  constructor(options: StabilizerOptions = {}) {
    this.stabilityMs = options.stabilityMs ?? 85;
    this.centsTolerance = options.centsTolerance ?? 35;
    this.minClarity = options.minClarity ?? 0.8;
    this.retriggerSilenceMs = options.retriggerSilenceMs ?? 40;
    this.retriggerCooldownMs = options.retriggerCooldownMs ?? 180;
  }

  reset(): void {
    this.candidateMidi = null;
    this.candidateStartMs = 0;
    this.lastLockedMidi = null;
    this.lastLockedMs = 0;
    this.silenceStartMs = null;
    this.prevRms = 0;
  }

  push(result: PitchDetectionResult, timestampMs: number): StabilizedNoteEvent | null {
    const isValid =
      result.detected &&
      result.clarity >= this.minClarity &&
      Math.abs(result.cents) <= this.centsTolerance;

    const isTransientAttack =
      this.prevRms > 0.005 &&
      result.rms > this.prevRms * 1.8 &&
      timestampMs - this.lastLockedMs >= this.retriggerCooldownMs;

    this.prevRms = result.rms;

    if (!isValid) {
      if (this.silenceStartMs === null) {
        this.silenceStartMs = timestampMs;
      } else if (timestampMs - this.silenceStartMs >= this.retriggerSilenceMs) {
        this.lastLockedMidi = null;
      }
      this.candidateMidi = null;
      return null;
    }

    this.silenceStartMs = null;

    // 强瞬态攻击允许重新锁定同音
    if (isTransientAttack && result.midi === this.lastLockedMidi) {
      this.lastLockedMidi = null;
      this.candidateMidi = result.midi;
      this.candidateStartMs = timestampMs;
      return null;
    }

    if (this.candidateMidi !== result.midi) {
      this.candidateMidi = result.midi;
      this.candidateStartMs = timestampMs;
      return null;
    }

    if (
      timestampMs - this.candidateStartMs >= this.stabilityMs &&
      result.midi !== this.lastLockedMidi
    ) {
      this.lastLockedMidi = result.midi;
      this.lastLockedMs = timestampMs;
      return {
        midi: result.midi,
        frequency: result.frequency,
        cents: result.cents,
        clarity: result.clarity,
        rms: result.rms,
        timestampMs,
      };
    }

    return null;
  }
}
