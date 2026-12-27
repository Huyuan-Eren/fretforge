import { describe, expect, it } from 'vitest';
import { detectPitchYIN, PitchStabilizer } from '../yinPitch';
import { freqToMidiFloat } from '../../music/notes';

/** 合成带二次/三次泛音的模拟吉他波形 */
function makeGuitarWave(freq: number, sampleRate: number, length: number, amplitude = 0.45): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const sample =
      0.65 * Math.sin(2 * Math.PI * freq * t) +
      0.24 * Math.sin(2 * Math.PI * freq * 2 * t) +
      0.11 * Math.sin(2 * Math.PI * freq * 3 * t);
    buf[i] = sample * amplitude;
  }
  return buf;
}

describe('YIN 音高检测算法', () => {
  const sampleRate = 44100;
  const cases = [
    { name: 'E2 (6弦空弦)', freq: 82.41, midi: 40 },
    { name: 'A2 (5弦空弦)', freq: 110.0, midi: 45 },
    { name: 'C4 (3弦5品)', freq: 261.63, midi: 60 },
    { name: 'E5 (1弦12品)', freq: 659.25, midi: 76 },
    { name: 'E6 (1弦24品)', freq: 1318.51, midi: 88 },
  ];

  for (const tc of cases) {
    it(`精确检出 ${tc.name} 且音分误差 <= 5 cents`, () => {
      const wave = makeGuitarWave(tc.freq, sampleRate, 4096);
      const res = detectPitchYIN(wave, sampleRate);
      expect(res.detected).toBe(true);
      expect(res.midi).toBe(tc.midi);
      const expectedMidiFloat = freqToMidiFloat(tc.freq);
      const centsError = Math.abs((res.midiFloat - expectedMidiFloat) * 100);
      expect(centsError).toBeLessThanOrEqual(5);
    });
  }

  it('低于噪声门限的微弱信号可靠拒识', () => {
    const quiet = makeGuitarWave(220, sampleRate, 4096, 0.004);
    const res = detectPitchYIN(quiet, sampleRate, { noiseGate: 0.015 });
    expect(res.detected).toBe(false);
  });

  it('纯伪随机白噪声不可误判为有效乐音', () => {
    const noise = new Float32Array(4096);
    let seed = 42;
    for (let i = 0; i < noise.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      noise[i] = (seed / 0xffffffff) * 0.4 - 0.2;
    }
    const res = detectPitchYIN(noise, sampleRate);
    expect(res.detected).toBe(false);
  });
});

describe('PitchStabilizer 防抖锁音状态机', () => {
  it('连续稳定达到 85ms 后触发一次，静音后允许同音再次触发', () => {
    const st = new PitchStabilizer({ stabilityMs: 85, retriggerSilenceMs: 40 });
    const frame = {
      detected: true,
      frequency: 110,
      midi: 45,
      midiFloat: 45,
      cents: 0,
      clarity: 0.96,
      rms: 0.2,
    };
    const silent = {
      detected: false,
      frequency: 0,
      midi: 0,
      midiFloat: 0,
      cents: 0,
      clarity: 0,
      rms: 0.001,
    };

    expect(st.push(frame, 0)).toBeNull();
    expect(st.push(frame, 50)).toBeNull();
    const lock1 = st.push(frame, 95);
    expect(lock1).not.toBeNull();
    expect(lock1?.midi).toBe(45);

    // 同一持续音不应重复触发
    expect(st.push(frame, 160)).toBeNull();

    // 经过静音间隔后重新拨同一音高可再触发
    expect(st.push(silent, 200)).toBeNull();
    expect(st.push(silent, 260)).toBeNull();
    expect(st.push(frame, 300)).toBeNull();
    const lock2 = st.push(frame, 400);
    expect(lock2).not.toBeNull();
    expect(lock2?.midi).toBe(45);
  });
});
