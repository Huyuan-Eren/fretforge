import type { MobileOrientationMode } from '../training/types';

interface LockableScreenOrientation {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

export interface OrientationApplyResult {
  nativeLocked: boolean;
  notice?: string;
}

/**
 * 应用移动端屏幕方向偏好：
 * - landscape：在支持全屏与方向锁定的浏览器（如 Android Chrome）尽力触发原生锁横屏；
 *   不支持或被拒绝（如 iOS Safari）时静默回退到布局切换并提示可使用「90°横屏」浮层。
 * - portrait / auto：安全解除方向锁定并退出全屏。
 */
export async function applyMobileOrientation(
  mode: MobileOrientationMode,
): Promise<OrientationApplyResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { nativeLocked: false };
  }

  const orientation = (window.screen as { orientation?: LockableScreenOrientation } | undefined)
    ?.orientation;

  if (mode === 'landscape') {
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen();
      }
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        return { nativeLocked: true };
      }
    } catch {
      // iOS Safari 或权限限制下静默回退
    }
    return {
      nativeLocked: false,
      notice: '已切至横屏宽指板布局；若设备锁定竖屏，可点击指板上方「90°横屏」进入纯指板横屏模式',
    };
  }

  try {
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // 忽略未锁定时的异常
  }

  try {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
    }
  } catch {
    // 忽略退出全屏异常
  }

  return { nativeLocked: false };
}
