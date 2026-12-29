export const HOLD_TO_DELETE_DEFAULTS = {
  holdMs: 1500,
  compactHoldMs: 1000,
  resetMs: 180,
  ringWidth: 3,
  compactRingWidth: 2.5,
  ringOutset: 4,
  fullOffset: 100,
  brightnessThreshold: 0.85,
  maxBrightnessBoost: 0.45,
} as const;

export const HOLD_TO_DELETE_SIZES = {
  default: { width: 196, height: 42, radius: 12 },
  compact: { width: 112, height: 32, radius: 10 },
} as const;

export type HoldToDeleteSize = keyof typeof HOLD_TO_DELETE_SIZES;

export type HoldPoint = { x: number; y: number };
export type HoldRect = { left: number; top: number; right: number; bottom: number };
export type HoldButtonBox = { width: number; height: number; radius: number };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export function isPointInHoldRect(point: HoldPoint, rect: HoldRect): boolean {
  return (
    point.x >= rect.left &&
    point.x <= rect.right &&
    point.y >= rect.top &&
    point.y <= rect.bottom
  );
}

export function holdProgress(elapsedMs: number, holdMs: number): number {
  if (!Number.isFinite(holdMs) || holdMs <= 0) return 1;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.min(1, elapsedMs / holdMs);
}

export function computeRingOffset(progress: number): number {
  return HOLD_TO_DELETE_DEFAULTS.fullOffset * (1 - clamp01(progress));
}

export function computeRetreatDuration(shownProgress: number, resetMs: number): number {
  return Math.round(clamp01(shownProgress) * Math.max(0, resetMs));
}

export function computeHoldBrightness(shownProgress: number): string {
  const clamped = clamp01(shownProgress);
  const { brightnessThreshold, maxBrightnessBoost } = HOLD_TO_DELETE_DEFAULTS;
  if (clamped <= brightnessThreshold) return '';
  const boost =
    1 + ((clamped - brightnessThreshold) / (1 - brightnessThreshold)) * maxBrightnessBoost;
  return `brightness(${boost.toFixed(3)})`;
}

export function computeRingBox(
  box: HoldButtonBox,
  outset: number = HOLD_TO_DELETE_DEFAULTS.ringOutset,
): { width: number; height: number; outset: number } {
  return {
    width: box.width + outset * 2,
    height: box.height + outset * 2,
    outset,
  };
}
