import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_REVEAL_DEFAULTS,
  ThemeRevealController,
  computeRevealRadius,
  resolveRevealOrigin,
} from '../themeReveal';

function createMockAnimation() {
  return {
    cancel: vi.fn(),
    addEventListener: vi.fn(),
  } as unknown as Animation;
}

describe('themeReveal 几何计算', () => {
  it('resolveRevealOrigin 正确处理指针点击、键盘触发与关闭 fromClick', () => {
    expect(resolveRevealOrigin({ detail: 1, clientX: 120, clientY: 80 }, null, 1000, 600, true)).toEqual({
      x: 120,
      y: 80,
    });

    // 越界坐标会被钳制在视口内
    expect(resolveRevealOrigin({ detail: 1, clientX: 1200, clientY: -20 }, null, 1000, 600, true)).toEqual({
      x: 1000,
      y: 0,
    });

    // 键盘触发（detail === 0）回落到按钮中心
    const btn = document.createElement('button');
    btn.getBoundingClientRect = () =>
      ({ left: 100, top: 40, width: 80, height: 32 }) as DOMRect;
    expect(resolveRevealOrigin({ detail: 0, clientX: 0, clientY: 0 }, btn, 1000, 600, true)).toEqual({
      x: 140,
      y: 56,
    });

    // fromClick: false 返回视口中心
    expect(resolveRevealOrigin({ detail: 1, clientX: 10, clientY: 10 }, btn, 1000, 600, false)).toEqual({
      x: 500,
      y: 300,
    });
  });

  it('computeRevealRadius 返回到视口最远角的欧氏距离', () => {
    expect(computeRevealRadius({ x: 0, y: 0 }, 300, 400)).toBe(500);
    expect(computeRevealRadius({ x: 500, y: 300 }, 1000, 600)).toBeCloseTo(Math.hypot(500, 300), 6);
  });
});

describe('ThemeRevealController 切换与降级流程', () => {
  const originalStartVT = (document as { startViewTransition?: unknown }).startViewTransition;
  const originalAnimate = document.documentElement.animate;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.style.colorScheme = 'dark';
    window.innerWidth = 1000;
    window.innerHeight = 600;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  });

  afterEach(() => {
    (document as { startViewTransition?: unknown }).startViewTransition = originalStartVT;
    document.documentElement.animate = originalAnimate;
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('重复点击当前已激活主题时不触发动画或回调', () => {
    const startVT = vi.fn();
    (document as { startViewTransition?: unknown }).startViewTransition = startVT;
    const onCommit = vi.fn();
    const ctrl = new ThemeRevealController();

    ctrl.switchTheme({
      nextTheme: 'dark',
      currentTheme: 'dark',
      event: { detail: 1, clientX: 100, clientY: 100 },
      onCommit,
    });

    expect(startVT).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('支持 View Transitions 时同步更新 DOM 并播放圆形 clip-path 扩散动画', async () => {
    const animateSpy = vi.fn().mockImplementation(() => createMockAnimation());
    document.documentElement.animate = animateSpy;

    let resolveReady!: () => void;
    let resolveFinished!: () => void;
    const startVT = vi.fn((cb: () => void) => {
      cb();
      return {
        ready: new Promise<void>((r) => {
          resolveReady = r;
        }),
        finished: new Promise<void>((r) => {
          resolveFinished = r;
        }),
        skipTransition: vi.fn(),
      };
    });
    (document as { startViewTransition?: unknown }).startViewTransition = startVT;

    const onCommit = vi.fn();
    const ctrl = new ThemeRevealController();
    ctrl.switchTheme({
      nextTheme: 'light',
      currentTheme: 'dark',
      event: { detail: 1, clientX: 200, clientY: 100 },
      onCommit,
    });

    expect(startVT).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(onCommit).toHaveBeenCalledWith('light');

    resolveReady();
    await Promise.resolve();

    const expectedRadius = computeRevealRadius({ x: 200, y: 100 }, 1000, 600);
    expect(animateSpy).toHaveBeenCalledWith(
      {
        clipPath: [
          'circle(0px at 200px 100px)',
          `circle(${expectedRadius}px at 200px 100px)`,
        ],
      },
      {
        duration: THEME_REVEAL_DEFAULTS.duration,
        easing: 'ease-out',
        pseudoElement: '::view-transition-new(root)',
        fill: 'both',
      },
    );

    resolveFinished();
    await Promise.resolve();
  });

  it('不支持 View Transitions 时降级为 120ms opacity 淡入', () => {
    (document as { startViewTransition?: unknown }).startViewTransition = undefined;
    const animateSpy = vi.fn().mockImplementation(() => createMockAnimation());
    document.documentElement.animate = animateSpy;

    const onCommit = vi.fn();
    const ctrl = new ThemeRevealController();
    ctrl.switchTheme({
      nextTheme: 'light',
      currentTheme: 'dark',
      onCommit,
    });

    expect(onCommit).toHaveBeenCalledWith('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(animateSpy).toHaveBeenCalledWith(
      [{ opacity: 0.55 }, { opacity: 1 }],
      { duration: 120, easing: 'ease-out', fill: 'none' },
    );
  });

  it('prefers-reduced-motion: reduce 时跳过所有动画直接切换', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    const startVT = vi.fn();
    const animateSpy = vi.fn();
    (document as { startViewTransition?: unknown }).startViewTransition = startVT;
    document.documentElement.animate = animateSpy;

    const onCommit = vi.fn();
    const ctrl = new ThemeRevealController();
    ctrl.switchTheme({
      nextTheme: 'light',
      currentTheme: 'dark',
      onCommit,
    });

    expect(startVT).not.toHaveBeenCalled();
    expect(animateSpy).not.toHaveBeenCalled();
    expect(onCommit).toHaveBeenCalledWith('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('快速连点时跳过旧过渡并阻止过期回调覆盖最新主题', async () => {
    const skipFirst = vi.fn();
    let delayedFirstCommit: (() => void) | null = null;
    let callIdx = 0;

    (document as { startViewTransition?: unknown }).startViewTransition = vi.fn((cb: () => void) => {
      callIdx += 1;
      if (callIdx === 1) {
        delayedFirstCommit = cb;
        return {
          ready: Promise.resolve(),
          finished: new Promise<void>(() => {}),
          skipTransition: skipFirst,
        };
      }
      cb();
      return {
        ready: Promise.resolve(),
        finished: Promise.resolve(),
        skipTransition: vi.fn(),
      };
    });
    document.documentElement.animate = vi.fn().mockImplementation(() => createMockAnimation());

    const onCommit = vi.fn();
    const ctrl = new ThemeRevealController();

    ctrl.switchTheme({
      nextTheme: 'light',
      currentTheme: 'dark',
      event: { detail: 1, clientX: 100, clientY: 100 },
      onCommit,
    });
    ctrl.switchTheme({
      nextTheme: 'dark',
      currentTheme: 'dark',
      event: { detail: 1, clientX: 200, clientY: 100 },
      onCommit,
    });

    expect(skipFirst).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.theme).toBe('dark');

    // 模拟被跳过过渡的延迟回调，不得覆盖最新状态
    delayedFirstCommit!();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('dark');
  });
});
