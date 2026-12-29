import { describe, expect, it } from 'vitest';
import {
  ELASTIC_MAX_STRETCH,
  INK_ELASTIC_LIMIT,
  INK_LIMIT,
  NAV_INDICATOR_DEFAULTS,
  NAV_INDICATOR_EASE_PROGRESS,
  buildInkClipPath,
  computeIndicatorGeometry,
  computeInkFrame,
  createCubicBezier,
  detectWrappedRows,
} from '../navIndicator';

describe('navIndicator', () => {
  it('exposes exact default specifications', () => {
    expect(NAV_INDICATOR_DEFAULTS).toEqual({
      duration: 260,
      thickness: 2,
      glow: true,
      elastic: false,
      ink: true,
    });
  });

  it('solves cubic-bezier(0.2, 0.8, 0.2, 1) monotonically with boundary clamping', () => {
    const bezier = createCubicBezier(0.2, 0.8, 0.2, 1);
    expect(bezier(-0.5)).toBe(0);
    expect(bezier(0)).toBe(0);
    expect(bezier(1)).toBe(1);
    expect(bezier(1.5)).toBe(1);

    // Ease-out profile: progresses well past 0.5 at midpoint
    expect(bezier(0.5)).toBeGreaterThan(0.7);
    expect(NAV_INDICATOR_EASE_PROGRESS(0.5)).toBeCloseTo(bezier(0.5), 6);

    let prev = 0;
    for (let i = 1; i <= 10; i += 1) {
      const value = bezier(i / 10);
      expect(value).toBeGreaterThanOrEqual(prev);
      prev = value;
    }
  });

  it('computes geometry for plain bar and ink droplet modes', () => {
    const rect = {
      offsetLeft: 20,
      offsetTop: 4,
      offsetWidth: 100,
      offsetHeight: 36,
    };

    expect(computeIndicatorGeometry(rect, { ink: false, thickness: 2 })).toEqual({
      left: 20,
      width: 100,
      top: 40,
    });

    // Ink dot: diameter 4 * thickness = 8px, centered on bottom edge midpoint
    expect(computeIndicatorGeometry(rect, { ink: true, thickness: 2 })).toEqual({
      left: 66,
      width: 8,
      top: 36,
    });
  });

  it('generates valid SVG clip-path strings with waist pinch on stretch', () => {
    const restPath = buildInkClipPath(8, 8);
    expect(restPath).toBe('path("M 4 0 Q 4 0 4 0 A 4 4 0 0 1 4 8 Q 4 8 4 8 A 4 4 0 0 1 4 0 Z")');

    const stretchedPath = buildInkClipPath(32, 8);
    expect(stretchedPath).toContain('path("M 4 0 Q 16 4.6 28 0');
    const bottomCurve = stretchedPath.match(/Q (\d+(?:\.\d+)?) (\d+(?:\.\d+)?) 4 8/);
    expect(bottomCurve).not.toBeNull();
    expect(Number(bottomCurve?.[1])).toBeCloseTo(16, 6);
    expect(Number(bottomCurve?.[2])).toBeCloseTo(3.4, 6);

    // Safely clamps width smaller than baseWidth
    expect(buildInkClipPath(2, 8)).toBe(restPath);
  });

  it('stretches to peak near progress=0.6 and respects caps and container bounds', () => {
    const inkDefaultPeak = computeInkFrame({
      fromLeft: 10,
      fromWidth: 8,
      toLeft: 210,
      toWidth: 8,
      progress: 0.6,
      trackWidth: 400,
      ink: true,
      elastic: false,
    });
    expect(inkDefaultPeak.width).toBeCloseTo(8 + INK_LIMIT, 3);
    expect(inkDefaultPeak.clipPath).toContain('path("M');

    const inkElasticPeak = computeInkFrame({
      fromLeft: 10,
      fromWidth: 8,
      toLeft: 210,
      toWidth: 8,
      progress: 0.6,
      trackWidth: 400,
      ink: true,
      elastic: true,
    });
    expect(inkElasticPeak.width).toBeCloseTo(8 + INK_ELASTIC_LIMIT, 3);

    const plainElasticPeak = computeInkFrame({
      fromLeft: 10,
      fromWidth: 60,
      toLeft: 210,
      toWidth: 60,
      progress: 0.6,
      trackWidth: 400,
      ink: false,
      elastic: true,
    });
    expect(plainElasticPeak.width).toBeCloseTo(60 + ELASTIC_MAX_STRETCH, 3);
    expect(plainElasticPeak.clipPath).toBeNull();

    // Settles cleanly at progress=1
    const settled = computeInkFrame({
      fromLeft: 10,
      fromWidth: 8,
      toLeft: 210,
      toWidth: 8,
      progress: 1,
      trackWidth: 400,
      ink: true,
      elastic: false,
    });
    expect(settled.left).toBeCloseTo(210, 4);
    expect(settled.width).toBeCloseTo(8, 4);

    // Clamps to [0, trackWidth]
    const clampedLeft = computeInkFrame({
      fromLeft: 0,
      fromWidth: 8,
      toLeft: 10,
      toWidth: 8,
      progress: 0.3,
      trackWidth: 40,
      ink: true,
      elastic: true,
    });
    expect(clampedLeft.left).toBeGreaterThanOrEqual(0);
    expect(clampedLeft.left + clampedLeft.width).toBeLessThanOrEqual(40);
  });

  it('detects multi-row wrapping with tolerance', () => {
    expect(detectWrappedRows([])).toBe(false);
    expect(detectWrappedRows([4])).toBe(false);
    expect(detectWrappedRows([4, 5, 6])).toBe(false);
    expect(detectWrappedRows([4, 4, 42])).toBe(true);
  });
});
