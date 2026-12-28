import { describe, expect, it } from 'vitest';
import { computeScrollLeftForRange, resolveFretboardViewportMode } from '../fretboardLayout';

describe('resolveFretboardViewportMode 三态视窗策略', () => {
  it('手机竖屏进入 6 品大触控局部视窗', () => {
    const layout = resolveFretboardViewportMode(375, 812, 12, false);
    expect(layout.mode).toBe('portrait-window');
    expect(layout.windowSpan).toBe(6);
    expect(layout.minCssWidth).toBeNull();
  });

  it('手机横屏矮视口进入可横向滚动模式并压缩板高', () => {
    const iphoneLandscape = resolveFretboardViewportMode(844, 390, 12, false);
    expect(iphoneLandscape.mode).toBe('scrollable-neck');
    expect(iphoneLandscape.isShortLandscape).toBe(true);
    expect(iphoneLandscape.boardHeight).toBe(224);
    expect(iphoneLandscape.minCssWidth).toBeGreaterThanOrEqual(800);

    const seLandscape = resolveFretboardViewportMode(667, 375, 15, true);
    expect(seLandscape.mode).toBe('scrollable-neck');
    expect(seLandscape.boardHeight).toBe(224);
  });

  it('平板竖屏进入最小可读品宽横向滚动模式', () => {
    const ipadPortrait12 = resolveFretboardViewportMode(768, 1024, 12, false);
    const ipadPortrait15 = resolveFretboardViewportMode(768, 1024, 15, false);
    const ipadPortrait24 = resolveFretboardViewportMode(768, 1024, 24, false);
    expect(ipadPortrait12.mode).toBe('scrollable-neck');
    expect(ipadPortrait15.minCssWidth!).toBeGreaterThan(ipadPortrait12.minCssWidth!);
    expect(ipadPortrait24.minCssWidth!).toBeGreaterThan(ipadPortrait15.minCssWidth!);
  });

  it('平板横屏与桌面保持全指板总览（窄桌面 24 品除外）', () => {
    expect(resolveFretboardViewportMode(1024, 768, 12, false).mode).toBe('full-fit');
    expect(resolveFretboardViewportMode(1024, 768, 15, false).mode).toBe('full-fit');
    expect(resolveFretboardViewportMode(1024, 768, 24, false).mode).toBe('scrollable-neck');
    expect(resolveFretboardViewportMode(1440, 900, 12, true).boardHeight).toBe(312);
    expect(resolveFretboardViewportMode(1440, 900, 24, false).mode).toBe('full-fit');
  });

  it('移动端显式方向模式覆盖 auto 判定，桌面宽屏不受干扰', () => {
    const forcedPortraitOnLandscape = resolveFretboardViewportMode(844, 390, 12, false, 'portrait');
    expect(forcedPortraitOnLandscape.mode).toBe('portrait-window');
    expect(forcedPortraitOnLandscape.windowSpan).toBe(6);

    const forcedLandscapeOnPortrait = resolveFretboardViewportMode(375, 812, 12, false, 'landscape');
    expect(forcedLandscapeOnPortrait.mode).toBe('scrollable-neck');
    expect(forcedLandscapeOnPortrait.boardHeight).toBe(224);
    expect(forcedLandscapeOnPortrait.minCssWidth).toBeGreaterThanOrEqual(800);

    expect(resolveFretboardViewportMode(1440, 900, 12, false, 'portrait').mode).toBe('full-fit');
    expect(resolveFretboardViewportMode(1440, 900, 12, false, 'landscape').mode).toBe('full-fit');
  });
});

describe('computeScrollLeftForRange 横向居中滚动计算', () => {
  const fretXs = Array.from({ length: 14 }, (_, i) => i * 60); // 0..12 品等宽示意

  it('右手与左手镜像模式下高把位滚动方向相反且严格限制边界', () => {
    const rhHigh = computeScrollLeftForRange(fretXs, 0, [8, 11], 66, 920, 1000, 400, false);
    const lhHigh = computeScrollLeftForRange(fretXs, 0, [8, 11], 66, 920, 1000, 400, true);
    expect(rhHigh).toBeGreaterThan(lhHigh);
    expect(rhHigh).toBeLessThanOrEqual(600);
    expect(lhHigh).toBeGreaterThanOrEqual(0);

    // 无需滚动时返回 0
    expect(computeScrollLeftForRange(fretXs, 0, [5, 7], 66, 920, 800, 900, false)).toBe(0);
  });
});
