import { midiToFreq } from '../music/notes';
import { ensureAudioContext, getMasterInputNode } from './audioContext';

export interface PluckOptions {
  velocity?: number;
  durationSec?: number;
  brightness?: number;
  pickPosition?: number;
}

const activeTimers: number[] = [];

export function stopAllScheduledAudio(): void {
  while (activeTimers.length > 0) {
    const id = activeTimers.pop();
    if (id !== undefined) window.clearTimeout(id);
  }
}

/**
 * 纯数学 Karplus-Strong 拨弦物理建模合成（含一阶分数延迟线性/全通校正）。
 * 解决传统整数延迟线在 12–24 高把位出现的明显偏音问题。
 */
function synthesizePluckedBuffer(
  ctx: AudioContext,
  frequency: number,
  options: Required<PluckOptions>,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const totalSamples = Math.max(1024, Math.floor(sampleRate * options.durationSec));
  const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
  const out = buffer.getChannelData(0);

  const exactPeriod = sampleRate / Math.max(40, Math.min(2000, frequency));
  const intDelay = Math.max(2, Math.floor(exactPeriod));
  const frac = exactPeriod - intDelay;

  // 一阶全通插值系数：在低中高频下提供更平坦的幅频响应
  const allpassCoeff = (1 - frac) / (1 + frac);

  const ringSize = intDelay + 4;
  const ring = new Float32Array(ringSize);

  // 初始化拨弦激励噪声，并通过拨弦位置梳状滤波塑形音色
  const rawNoise = new Float32Array(intDelay);
  for (let i = 0; i < intDelay; i++) {
    rawNoise[i] = Math.random() * 2 - 1;
  }

  const pickOffset = Math.max(1, Math.min(intDelay - 1, Math.floor(intDelay * options.pickPosition)));
  let seedPrev = 0;
  for (let i = 0; i < intDelay; i++) {
    const combed = rawNoise[i] - 0.65 * rawNoise[(i + pickOffset) % intDelay];
    // 轻微预平滑避免刺耳白噪声起音
    const smoothed = 0.55 * combed + 0.45 * seedPrev;
    seedPrev = smoothed;
    ring[i] = smoothed * options.velocity;
  }

  // 根据音高自适应阻尼衰减：高音衰减略快，低音延音更饱满
  const pitchRatio = Math.max(0, Math.min(1, (frequency - 82) / 900));
  const decay = 0.9965 - pitchRatio * 0.0045;
  const lpBlend = Math.max(0.18, Math.min(0.65, options.brightness));

  let readIdx = 0;
  let prevFiltered = 0;
  let apPrevIn = 0;
  let apPrevOut = 0;

  for (let i = 0; i < totalSamples; i++) {
    const nextIdx = (readIdx + 1) % intDelay;
    const x0 = ring[readIdx];
    const x1 = ring[nextIdx];

    // 环路低通滤波模拟琴弦阻尼
    const lp = lpBlend * x0 + (1 - lpBlend) * x1;
    // 额外一阶平滑模拟尼龙/钢弦泛音衰减
    const damped = (0.76 * lp + 0.24 * prevFiltered) * decay;
    prevFiltered = damped;

    // 分数延迟全通插值
    const apOut = allpassCoeff * (damped - apPrevOut) + apPrevIn;
    apPrevIn = damped;
    apPrevOut = apOut;

    ring[readIdx] = apOut;

    // 极短起音淡入与尾部淡出防止爆音
    let env = 1;
    if (i < 24) env = i / 24;
    else if (i > totalSamples - 1800) env = (totalSamples - i) / 1800;

    out[i] = x0 * env;
    readIdx = nextIdx;
  }

  return buffer;
}

export async function playPluckedNote(midi: number, opts: PluckOptions = {}): Promise<void> {
  const ctx = await ensureAudioContext();
  const masterIn = getMasterInputNode();
  if (!ctx || !masterIn) return;

  const freq = midiToFreq(midi);
  const fullOpts: Required<PluckOptions> = {
    velocity: opts.velocity ?? 0.65,
    durationSec: opts.durationSec ?? (midi < 52 ? 2.6 : midi < 64 ? 2.0 : 1.55),
    brightness: opts.brightness ?? 0.46,
    pickPosition: opts.pickPosition ?? 0.22,
  };

  const buffer = synthesizePluckedBuffer(ctx, freq, fullOpts);
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  // 轻微琴体共鸣滤波
  const bodyFilter = ctx.createBiquadFilter();
  bodyFilter.type = 'lowshelf';
  bodyFilter.frequency.value = 180;
  bodyFilter.gain.value = 2.8;

  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'lowpass';
  airFilter.frequency.value = midi < 50 ? 2800 : 4200;

  const gain = ctx.createGain();
  gain.gain.value = 0.85;

  src.connect(bodyFilter);
  bodyFilter.connect(airFilter);
  airFilter.connect(gain);
  gain.connect(masterIn);

  src.start(ctx.currentTime);
}

export function playArpeggio(midis: number[], stepMs = 155, velocity = 0.62): void {
  stopAllScheduledAudio();
  midis.forEach((midi, idx) => {
    const id = window.setTimeout(() => {
      void playPluckedNote(midi, { velocity });
    }, idx * stepMs);
    activeTimers.push(id);
  });
}

export function playChordStrum(midis: number[], strumMs = 28): void {
  stopAllScheduledAudio();
  const sorted = [...midis].sort((a, b) => a - b);
  sorted.forEach((midi, idx) => {
    const id = window.setTimeout(() => {
      void playPluckedNote(midi, { velocity: 0.44, durationSec: 2.3 });
    }, idx * strumMs);
    activeTimers.push(id);
  });
}

/** 答对/答错轻反馈提示音 */
export async function playFeedbackTone(kind: 'correct' | 'wrong'): Promise<void> {
  const ctx = await ensureAudioContext();
  const masterIn = getMasterInputNode();
  if (!ctx || !masterIn) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = kind === 'correct' ? 'triangle' : 'sawtooth';
  osc.frequency.setValueAtTime(kind === 'correct' ? 880 : 196, now);
  if (kind === 'correct') {
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.08);
  } else {
    osc.frequency.linearRampToValueAtTime(155, now + 0.14);
  }

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(kind === 'correct' ? 0.09 : 0.055, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

  osc.connect(gain);
  gain.connect(masterIn);
  osc.start(now);
  osc.stop(now + 0.2);
}
