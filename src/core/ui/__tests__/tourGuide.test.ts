import { describe, expect, it } from 'vitest';
import {
  TOUR_MORPH_EASE,
  computePopoverPosition,
  computeSpotlightRect,
  getTourStepsForPage,
  interpolateSpotlightRect,
} from '../tourGuide';

describe('tourGuide', () => {
  it('returns concise step lists for each page and adapts copy by proficiency tier', () => {
    const exploreBeginner = getTourStepsForPage('explore', 'beginner');
    const exploreAdvanced = getTourStepsForPage('explore', 'advanced');
    const practiceSteps = getTourStepsForPage('practice', 'beginner');
    const analyticsSteps = getTourStepsForPage('analytics', 'beginner');

    expect(exploreBeginner).toHaveLength(5);
    expect(exploreAdvanced).toHaveLength(5);
    expect(practiceSteps).toHaveLength(5);
    expect(analyticsSteps).toHaveLength(4);

    // Beginner copy shields advanced system terms while advanced copy surfaces them
    expect(exploreBeginner[1].description).not.toContain('3NPS');
    expect(exploreAdvanced[1].description).toContain('3NPS');
    expect(exploreBeginner[0].selectors).toContain('[data-tour="desktop-nav"]');
    expect(exploreBeginner[0].selectors).toContain('[data-tour="mobile-nav"]');
  });

  it('expands spotlight rect with padding and clamps strictly inside viewport', () => {
    const normal = computeSpotlightRect(
      { left: 100, top: 200, width: 300, height: 80 },
      { width: 1280, height: 800 },
      8,
      14,
    );
    expect(normal).toEqual({
      left: 92,
      top: 192,
      right: 408,
      bottom: 288,
      width: 316,
      height: 96,
      radius: 14,
    });

    const clamped = computeSpotlightRect(
      { left: -20, top: 750, width: 1400, height: 120 },
      { width: 1280, height: 800 },
      8,
      14,
    );
    expect(clamped.left).toBe(0);
    expect(clamped.right).toBe(1280);
    expect(clamped.bottom).toBe(800);
    expect(clamped.width).toBe(1280);
    expect(clamped.height).toBe(58);
  });

  it('uses preferred placement when space allows and flips automatically when blocked', () => {
    const desktop = { width: 1280, height: 800 };
    const pop = { width: 340, height: 200 };

    const below = computePopoverPosition(
      computeSpotlightRect({ left: 400, top: 100, width: 300, height: 60 }, desktop),
      pop,
      desktop,
      'bottom',
    );
    expect(below.placement).toBe('bottom');
    expect(below.top).toBeGreaterThanOrEqual(168);
    expect(below.arrowLeft).not.toBeNull();
    expect(below.arrowTop).toBeNull();

    // Near bottom edge: preferred 'bottom' must flip to 'top'
    const flipped = computePopoverPosition(
      computeSpotlightRect({ left: 400, top: 700, width: 300, height: 70 }, desktop),
      pop,
      desktop,
      'bottom',
    );
    expect(flipped.placement).toBe('top');
    expect(flipped.top + pop.height).toBeLessThanOrEqual(700);
  });

  it('clamps popover and arrow safely on narrow mobile viewports with tall targets', () => {
    const mobile = { width: 360, height: 640 };
    const pop = { width: 336, height: 220 };
    const tallSpotlight = computeSpotlightRect(
      { left: 10, top: 60, width: 340, height: 500 },
      mobile,
    );

    const layout = computePopoverPosition(tallSpotlight, pop, mobile, 'bottom', 14, 12);
    expect(layout.left).toBeGreaterThanOrEqual(12);
    expect(layout.left + pop.width).toBeLessThanOrEqual(348);
    expect(layout.top).toBeGreaterThanOrEqual(12);
    expect(layout.top + pop.height).toBeLessThanOrEqual(628);
    if (layout.arrowLeft !== null) {
      expect(layout.arrowLeft).toBeGreaterThanOrEqual(20);
      expect(layout.arrowLeft).toBeLessThanOrEqual(pop.width - 20);
    }
  });

  it('interpolates spotlight center and dimensions in lockstep across big-to-small transitions', () => {
    const big = computeSpotlightRect(
      { left: 40, top: 200, width: 1200, height: 400 },
      { width: 1280, height: 800 },
      0,
      16,
    );
    const small = computeSpotlightRect(
      { left: 900, top: 40, width: 140, height: 44 },
      { width: 1280, height: 800 },
      0,
      12,
    );

    expect(interpolateSpotlightRect(big, small, -1)).toEqual(big);
    expect(interpolateSpotlightRect(big, small, 0)).toEqual(big);
    expect(interpolateSpotlightRect(big, small, 1)).toEqual(small);
    expect(interpolateSpotlightRect(big, small, 2)).toEqual(small);

    const mid = interpolateSpotlightRect(big, small, 0.5);
    const t = TOUR_MORPH_EASE(0.5);
    const bigCx = big.left + big.width / 2;
    const bigCy = big.top + big.height / 2;
    const smallCx = small.left + small.width / 2;
    const smallCy = small.top + small.height / 2;

    expect(mid.left + mid.width / 2).toBeCloseTo(bigCx + (smallCx - bigCx) * t, 5);
    expect(mid.top + mid.height / 2).toBeCloseTo(bigCy + (smallCy - bigCy) * t, 5);
    expect(mid.width).toBeCloseTo(big.width + (small.width - big.width) * t, 5);
    expect(mid.height).toBeCloseTo(big.height + (small.height - big.height) * t, 5);
    expect(mid.right).toBeCloseTo(mid.left + mid.width, 5);
    expect(mid.bottom).toBeCloseTo(mid.top + mid.height, 5);
  });
});
