import { flushSync } from 'react-dom';
import type { ColorTheme } from '../training/types';

export const THEME_REVEAL_DEFAULTS = {
  duration: 350,
  minDuration: 200,
  maxDuration: 700,
  easing: 'ease-out',
  fromClick: true,
  fade: true,
  fadeDuration: 120,
  fadeFromOpacity: 0.55,
} as const;

export interface RevealPoint {
  x: number;
  y: number;
}

export interface ClickCoordsLike {
  detail: number;
  clientX: number;
  clientY: number;
}

interface ActiveViewTransition {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/**
 * 解析圆形揭示动画的起点坐标：
 * - 关闭 fromClick 时取视口中心
 * - 鼠标/触屏点击取指针坐标（限制在视口内）
 * - 键盘触发（detail === 0）回落到触发按钮中心
 */
export function resolveRevealOrigin(
  clickEvent: ClickCoordsLike | null | undefined,
  triggerElement: HTMLElement | null | undefined,
  viewportWidth: number,
  viewportHeight: number,
  fromClick = true,
): RevealPoint {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);

  if (!fromClick) {
    return { x: safeW / 2, y: safeH / 2 };
  }

  if (
    clickEvent &&
    clickEvent.detail > 0 &&
    (clickEvent.clientX !== 0 || clickEvent.clientY !== 0)
  ) {
    return {
      x: clamp(clickEvent.clientX, 0, safeW),
      y: clamp(clickEvent.clientY, 0, safeH),
    };
  }

  if (triggerElement && typeof triggerElement.getBoundingClientRect === 'function') {
    const rect = triggerElement.getBoundingClientRect();
    return {
      x: clamp(rect.left + rect.width / 2, 0, safeW),
      y: clamp(rect.top + rect.height / 2, 0, safeH),
    };
  }

  return { x: safeW / 2, y: safeH / 2 };
}

/** 计算从起点覆盖视口最远角的最小圆半径 */
export function computeRevealRadius(
  origin: RevealPoint,
  viewportWidth: number,
  viewportHeight: number,
): number {
  const dx = Math.max(origin.x, viewportWidth - origin.x);
  const dy = Math.max(origin.y, viewportHeight - origin.y);
  return Math.hypot(dx, dy);
}

/** 同步将主题属性写入 DOM（确保 View Transition 捕获到最新快照） */
export function applyThemeDomAttributes(theme: ColorTheme, doc: Document = document): void {
  doc.documentElement.dataset.theme = theme;
  doc.documentElement.style.colorScheme = theme;
  const metaTheme = doc.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'light' ? '#F5F2EB' : '#121110');
  }
}

export interface SwitchThemeOptions {
  nextTheme: ColorTheme;
  currentTheme: ColorTheme;
  event?: ClickCoordsLike | null;
  triggerElement?: HTMLElement | null;
  onCommit: (theme: ColorTheme) => void;
  duration?: number;
  fromClick?: boolean;
  fade?: boolean;
}

/**
 * 圆形遮罩主题揭示控制器（View Transitions API + WAAPI clip-path）：
 * - 支持快速连点竞态保护（sequence + pendingTheme + skipTransition）
 * - 不支持 View Transitions 时降级为 120ms opacity 淡入
 * - 尊重 prefers-reduced-motion: reduce
 */
export class ThemeRevealController {
  private sequence = 0;
  private activeTransition: ActiveViewTransition | null = null;
  private activeFades: Animation[] = [];
  private pendingTheme: ColorTheme | null = null;

  stop(): void {
    const fades = this.activeFades;
    this.activeFades = [];
    for (const anim of fades) {
      try {
        anim.cancel();
      } catch {
        // 动画可能已经结束
      }
    }

    this.sequence += 1;
    const pending = this.activeTransition;
    this.activeTransition = null;
    if (pending) {
      try {
        pending.skipTransition();
      } catch {
        // 过渡可能已经终止
      }
    }
  }

  cleanup(): void {
    this.stop();
    this.pendingTheme = null;
  }

  syncExternalTheme(theme: ColorTheme): void {
    if (!this.activeTransition) {
      this.pendingTheme = theme;
    }
  }

  switchTheme({
    nextTheme,
    currentTheme,
    event = null,
    triggerElement = null,
    onCommit,
    duration = THEME_REVEAL_DEFAULTS.duration,
    fromClick = THEME_REVEAL_DEFAULTS.fromClick,
    fade = THEME_REVEAL_DEFAULTS.fade,
  }: SwitchThemeOptions): void {
    if (typeof document === 'undefined') {
      onCommit(nextTheme);
      return;
    }

    const effectiveCurrent = this.pendingTheme ?? currentTheme;
    if (nextTheme === effectiveCurrent) {
      return;
    }

    const doc = document;
    const startViewTransition = (
      doc as unknown as {
        startViewTransition?: (updateCallback: () => void) => ActiveViewTransition;
      }
    ).startViewTransition;
    const view = doc.defaultView;
    const viewportWidth = view?.innerWidth || doc.documentElement.clientWidth || 1;
    const viewportHeight = view?.innerHeight || doc.documentElement.clientHeight || 1;

    const origin = resolveRevealOrigin(event, triggerElement, viewportWidth, viewportHeight, fromClick);
    const radius = computeRevealRadius(origin, viewportWidth, viewportHeight);
    const durationMs = clamp(
      duration,
      THEME_REVEAL_DEFAULTS.minDuration,
      THEME_REVEAL_DEFAULTS.maxDuration,
    );
    const reduced =
      view?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    this.pendingTheme = nextTheme;
    this.stop();
    const seq = this.sequence;

    const commit = () => {
      if (this.sequence !== seq) return;
      applyThemeDomAttributes(nextTheme, doc);
      flushSync(() => {
        onCommit(nextTheme);
      });
    };

    const fadeFallback = () => {
      commit();
      if (!fade || reduced) return;
      if (typeof doc.documentElement.animate !== 'function') return;
      try {
        const animation = doc.documentElement.animate(
          [{ opacity: THEME_REVEAL_DEFAULTS.fadeFromOpacity }, { opacity: 1 }],
          {
            duration: THEME_REVEAL_DEFAULTS.fadeDuration,
            easing: THEME_REVEAL_DEFAULTS.easing,
            fill: 'none',
          },
        );
        this.activeFades = [...this.activeFades, animation];
        const forget = () => {
          this.activeFades = this.activeFades.filter((item) => item !== animation);
        };
        animation.addEventListener?.('finish', forget, { once: true });
        animation.addEventListener?.('cancel', forget, { once: true });
      } catch {
        // 旧环境不支持 WAAPI 时保持已切换的主题
      }
    };

    if (reduced || typeof startViewTransition !== 'function') {
      fadeFallback();
      return;
    }

    let transition: ActiveViewTransition;
    try {
      transition = startViewTransition.call(doc, commit);
    } catch {
      fadeFallback();
      return;
    }

    this.activeTransition = transition;

    transition.ready
      .then(() => {
        if (this.sequence !== seq) return;
        if (!doc.documentElement.isConnected) {
          try {
            transition.skipTransition();
          } catch {
            // 忽略
          }
          return;
        }
        try {
          doc.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${origin.x}px ${origin.y}px)`,
                `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
              ],
            },
            {
              duration: durationMs,
              easing: THEME_REVEAL_DEFAULTS.easing,
              pseudoElement: '::view-transition-new(root)',
              fill: 'both',
            },
          );
        } catch {
          // clipPath 动画异常时保留已完成的主题切换
        }
      })
      .catch(() => {
        // skipTransition 会触发 ready reject，按预期静默忽略
      });

    transition.finished
      .catch(() => {
        // 忽略中断 rejection
      })
      .finally(() => {
        if (this.activeTransition === transition) {
          this.activeTransition = null;
        }
      });
  }
}
