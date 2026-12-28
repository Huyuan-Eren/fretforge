import type { MobileOrientationMode } from '../../core/training/types';

export type FretboardViewportMode = 'portrait-window' | 'scrollable-neck' | 'full-fit';

export interface FretboardLayoutMetrics {
  mode: FretboardViewportMode;
  isShortLandscape: boolean;
  windowSpan: number;
  svgWidth: number;
  boardHeight: number;
  minCssWidth: number | null;
}

const MIN_READABLE_FRET_PX = 58;
const HORIZONTAL_PADDING_PX = 86;

/**
 * 解析三态指板视窗布局：
 * - 移动端/平板视口下支持显式 orientationMode（auto / portrait / landscape）覆盖
 * - 手机竖屏（<640px 且竖向）：6 品大触控局部视窗 + 把位快跳
 * - 平板竖屏 / 手机横屏 / 窄屏 24 品：最小可读品宽 + 横向平滑滚动
 * - 平板横屏 / 桌面宽屏：全指板一屏总览
 */
export function resolveFretboardViewportMode(
  viewportWidth: number,
  viewportHeight: number,
  fretCount: number,
  largeDisplay: boolean,
  orientationMode: MobileOrientationMode = 'auto',
): FretboardLayoutMetrics {
  const safeW = Math.max(320, viewportWidth);
  const safeH = Math.max(280, viewportHeight);
  const baseSvgWidth = Math.max(920, fretCount === 24 ? 1320 : fretCount === 15 ? 1040 : 920);
  const minReadableWidth = HORIZONTAL_PADDING_PX + (fretCount + 1) * MIN_READABLE_FRET_PX;
  const isTouchSizedViewport = safeW < 1024 || safeH < 640;

  if (isTouchSizedViewport && orientationMode === 'portrait') {
    return {
      mode: 'portrait-window',
      isShortLandscape: false,
      windowSpan: 6,
      svgWidth: 560,
      boardHeight: 256,
      minCssWidth: null,
    };
  }

  if (isTouchSizedViewport && orientationMode === 'landscape') {
    return {
      mode: 'scrollable-neck',
      isShortLandscape: true,
      windowSpan: fretCount + 1,
      svgWidth: baseSvgWidth,
      boardHeight: 224,
      minCssWidth: minReadableWidth,
    };
  }

  const isPhonePortrait = safeW < 640 && safeH >= safeW;
  const isShortLandscape = safeH <= 500 && safeW > safeH;

  if (isPhonePortrait) {
    return {
      mode: 'portrait-window',
      isShortLandscape: false,
      windowSpan: 6,
      svgWidth: 560,
      boardHeight: 256,
      minCssWidth: null,
    };
  }

  const needsScroll = isShortLandscape || safeW < 1024 || (fretCount === 24 && safeW < 1200);
  const boardHeight = isShortLandscape ? 224 : largeDisplay ? 312 : 276;

  if (needsScroll) {
    return {
      mode: 'scrollable-neck',
      isShortLandscape,
      windowSpan: fretCount + 1,
      svgWidth: baseSvgWidth,
      boardHeight,
      minCssWidth: minReadableWidth,
    };
  }

  return {
    mode: 'full-fit',
    isShortLandscape: false,
    windowSpan: fretCount + 1,
    svgWidth: baseSvgWidth,
    boardHeight,
    minCssWidth: null,
  };
}

/**
 * 计算将目标品位范围 [fMin, fMax] 横向滚动居中到可视区域所需的 scrollLeft（兼容左手镜像）。
 */
export function computeScrollLeftForRange(
  fretXs: readonly number[],
  effectiveStart: number,
  focusRange: [number, number],
  leftPad: number,
  svgWidth: number,
  scrollWidth: number,
  clientWidth: number,
  leftHanded: boolean,
): number {
  const count = fretXs.length - 1;
  if (count <= 0 || svgWidth <= 0 || scrollWidth <= clientWidth) return 0;

  const maxFret = effectiveStart + count - 1;
  const rawMin = Math.min(focusRange[0], focusRange[1]);
  const rawMax = Math.max(focusRange[0], focusRange[1]);
  const fMin = Math.max(effectiveStart, Math.min(maxFret, rawMin));
  const fMax = Math.max(fMin, Math.min(maxFret, rawMax));

  const idxMin = fMin - effectiveStart;
  const idxMax = fMax - effectiveStart;
  const totalBoardWidth = fretXs[count];

  let startSvgX: number;
  let endSvgX: number;
  if (!leftHanded) {
    startSvgX = leftPad + fretXs[idxMin];
    endSvgX = leftPad + fretXs[idxMax + 1];
  } else {
    startSvgX = leftPad + totalBoardWidth - fretXs[idxMax + 1];
    endSvgX = leftPad + totalBoardWidth - fretXs[idxMin];
  }

  const centerSvgX = (startSvgX + endSvgX) / 2;
  const centerPx = (centerSvgX / svgWidth) * scrollWidth;
  const maxScrollLeft = Math.max(0, scrollWidth - clientWidth);
  return Math.max(0, Math.min(maxScrollLeft, Math.round(centerPx - clientWidth / 2)));
}
