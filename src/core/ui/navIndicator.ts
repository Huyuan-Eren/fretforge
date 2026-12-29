export const NAV_INDICATOR_DEFAULTS = {
  duration: 260,
  thickness: 2,
  glow: true,
  elastic: false,
  ink: true,
} as const;

export const NAV_INDICATOR_EASING = {
  css: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  points: [0.2, 0.8, 0.2, 1] as const,
} as const;

export const ELASTIC_STRETCH_UNTIL = 0.6;
export const ELASTIC_MAX_STRETCH = 12;
export const INK_RATIO = 0.65;
export const INK_LIMIT = 48;
export const INK_ELASTIC_LIMIT = 84;
export const INK_SWIPE_THRESHOLD = 5;

export type IndicatorGeometry = {
  left: number;
  width: number;
  top: number;
};

export type TabOffsetRect = {
  offsetLeft: number;
  offsetTop: number;
  offsetWidth: number;
  offsetHeight: number;
};

export type InkFrameParams = {
  fromLeft: number;
  fromWidth: number;
  toLeft: number;
  toWidth: number;
  progress: number;
  trackWidth: number;
  ink: boolean;
  elastic: boolean;
};

export type InkFrameResult = {
  left: number;
  width: number;
  clipPath: string | null;
};

export function createCubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const curveX = (t: number) =>
    3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const curveY = (t: number) =>
    3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;

  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let low = 0;
    let high = 1;
    let t = x;
    for (let index = 0; index < 12; index += 1) {
      t = (low + high) / 2;
      if (curveX(t) < x) low = t;
      else high = t;
    }
    return curveY(t);
  };
}

const [EASE_X1, EASE_Y1, EASE_X2, EASE_Y2] = NAV_INDICATOR_EASING.points;
export const NAV_INDICATOR_EASE_PROGRESS = createCubicBezier(
  EASE_X1,
  EASE_Y1,
  EASE_X2,
  EASE_Y2,
);

export const easeOutCubic = (value: number): number => 1 - Math.pow(1 - value, 3);

export const easeInOutCubic = (value: number): number =>
  value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;

export function computeIndicatorGeometry(
  rect: TabOffsetRect,
  opts: { ink: boolean; thickness: number },
): IndicatorGeometry {
  const { ink, thickness } = opts;
  return {
    left: ink
      ? rect.offsetLeft + rect.offsetWidth / 2 - thickness * 2
      : rect.offsetLeft,
    width: ink ? thickness * 4 : rect.offsetWidth,
    top: rect.offsetTop + rect.offsetHeight - (ink ? thickness * 2 : 0),
  };
}

export function buildInkClipPath(width: number, baseWidth: number): string {
  const safeBase = Math.max(1, baseWidth);
  const safeWidth = Math.max(safeBase, width);
  const r = safeBase / 2;
  const end = safeWidth - r;
  const mid = safeWidth / 2;
  const pinch = Math.min(1.15 * r, Math.max(0, (safeWidth - safeBase) / 3));
  return `path("M ${r} 0 Q ${mid} ${pinch} ${end} 0 A ${r} ${r} 0 0 1 ${end} ${safeBase} Q ${mid} ${safeBase - pinch} ${r} ${safeBase} A ${r} ${r} 0 0 1 ${r} 0 Z")`;
}

export function computeInkFrame(params: InkFrameParams): InkFrameResult {
  const {
    fromLeft,
    fromWidth,
    toLeft,
    toWidth,
    progress,
    trackWidth,
    ink,
    elastic,
  } = params;

  const clampedProgress = Math.min(1, Math.max(0, progress));
  const baseWidth = Math.max(1, toWidth);
  const fromCenter = fromLeft + fromWidth / 2;
  const toCenter = toLeft + toWidth / 2;
  const distance = Math.abs(toCenter - fromCenter);
  const maxStretch = ink
    ? Math.min(elastic ? INK_ELASTIC_LIMIT : INK_LIMIT, distance * INK_RATIO)
    : Math.min(ELASTIC_MAX_STRETCH, distance);

  const eased = NAV_INDICATOR_EASE_PROGRESS(clampedProgress);
  const center = fromCenter + (toCenter - fromCenter) * eased;
  const width = fromWidth + (toWidth - fromWidth) * eased;
  const envelope =
    clampedProgress <= ELASTIC_STRETCH_UNTIL
      ? easeOutCubic(clampedProgress / ELASTIC_STRETCH_UNTIL)
      : 1 -
        easeInOutCubic(
          (clampedProgress - ELASTIC_STRETCH_UNTIL) /
            (1 - ELASTIC_STRETCH_UNTIL),
        );
  const stretch = maxStretch * Math.max(0, envelope);

  const maxRight = Math.max(trackWidth, toLeft + toWidth);
  let left = Math.max(0, center - (width + stretch) / 2);
  let right = Math.min(maxRight, center + (width + stretch) / 2);

  if (right - left < 0.5) {
    left = toLeft;
    right = toLeft + toWidth;
  }

  const rawWidth = right - left;
  if (ink) {
    const safeWidth = Math.max(baseWidth, rawWidth);
    return {
      left,
      width: safeWidth,
      clipPath: buildInkClipPath(safeWidth, baseWidth),
    };
  }

  return {
    left,
    width: rawWidth,
    clipPath: null,
  };
}

export function detectWrappedRows(
  offsetTops: readonly number[],
  tolerancePx = 2,
): boolean {
  if (offsetTops.length <= 1) return false;
  const first = offsetTops[0];
  for (let i = 1; i < offsetTops.length; i += 1) {
    if (Math.abs(offsetTops[i] - first) > tolerancePx) {
      return true;
    }
  }
  return false;
}
