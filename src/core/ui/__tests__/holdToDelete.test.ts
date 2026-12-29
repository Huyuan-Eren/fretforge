import { describe, expect, it } from 'vitest';
import {
  HOLD_TO_DELETE_DEFAULTS,
  HOLD_TO_DELETE_SIZES,
  computeHoldBrightness,
  computeRetreatDuration,
  computeRingBox,
  computeRingOffset,
  holdProgress,
  isPointInHoldRect,
} from '../holdToDelete';

describe('holdToDelete', () => {
  it('exposes expected default timings and locked button sizes', () => {
    expect(HOLD_TO_DELETE_DEFAULTS.holdMs).toBe(1500);
    expect(HOLD_TO_DELETE_DEFAULTS.compactHoldMs).toBe(1000);
    expect(HOLD_TO_DELETE_DEFAULTS.resetMs).toBe(180);
    expect(HOLD_TO_DELETE_DEFAULTS.ringOutset).toBe(4);
    expect(HOLD_TO_DELETE_SIZES.default).toEqual({ width: 196, height: 42, radius: 12 });
    expect(HOLD_TO_DELETE_SIZES.compact).toEqual({ width: 112, height: 32, radius: 10 });
  });

  it('computes linear hold progress with clamping and non-finite guards', () => {
    expect(holdProgress(0, 1500)).toBe(0);
    expect(holdProgress(-50, 1500)).toBe(0);
    expect(holdProgress(750, 1500)).toBeCloseTo(0.5, 6);
    expect(holdProgress(1500, 1500)).toBe(1);
    expect(holdProgress(2200, 1500)).toBe(1);
    expect(holdProgress(500, 0)).toBe(1);
    expect(holdProgress(500, Number.NaN)).toBe(1);
    expect(holdProgress(Number.NaN, 1500)).toBe(0);
  });

  it('maps progress to SVG stroke-dashoffset accurately', () => {
    expect(computeRingOffset(-0.2)).toBe(100);
    expect(computeRingOffset(0)).toBe(100);
    expect(computeRingOffset(0.5)).toBe(50);
    expect(computeRingOffset(1)).toBe(0);
    expect(computeRingOffset(1.4)).toBe(0);
  });

  it('scales cancel retreat duration proportionally to shown progress', () => {
    expect(computeRetreatDuration(0, 180)).toBe(0);
    expect(computeRetreatDuration(0.5, 180)).toBe(90);
    expect(computeRetreatDuration(1, 180)).toBe(180);
    expect(computeRetreatDuration(1.5, 180)).toBe(180);
    expect(computeRetreatDuration(0.5, -10)).toBe(0);
  });

  it('applies final-stretch brightness boost only above 85% progress', () => {
    expect(computeHoldBrightness(0)).toBe('');
    expect(computeHoldBrightness(0.85)).toBe('');
    expect(computeHoldBrightness(1)).toBe('brightness(1.450)');
    expect(computeHoldBrightness(0.925)).toBe('brightness(1.225)');
  });

  it('checks pointer containment inclusively against live button rect', () => {
    const rect = { left: 10, top: 20, right: 206, bottom: 62 };
    expect(isPointInHoldRect({ x: 10, y: 20 }, rect)).toBe(true);
    expect(isPointInHoldRect({ x: 206, y: 62 }, rect)).toBe(true);
    expect(isPointInHoldRect({ x: 100, y: 40 }, rect)).toBe(true);
    expect(isPointInHoldRect({ x: 9.9, y: 40 }, rect)).toBe(false);
    expect(isPointInHoldRect({ x: 206.1, y: 40 }, rect)).toBe(false);
    expect(isPointInHoldRect({ x: 100, y: 19.9 }, rect)).toBe(false);
    expect(isPointInHoldRect({ x: 100, y: 62.1 }, rect)).toBe(false);
  });

  it('computes outset SVG ring box dimensions', () => {
    expect(computeRingBox(HOLD_TO_DELETE_SIZES.default)).toEqual({
      width: 204,
      height: 50,
      outset: 4,
    });
    expect(computeRingBox(HOLD_TO_DELETE_SIZES.compact, 4)).toEqual({
      width: 120,
      height: 40,
      outset: 4,
    });
  });
});
