import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface RotatedFretboardModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: ReactNode;
  children: (stageViewport: { width: number; height: number }) => ReactNode;
}

/**
 * 独立 90° 纯指板横屏浮层：
 * 仅承载指板与单行操作条（不含任何原生 <select>），适配 iOS Safari 及系统锁定竖屏场景。
 */
export function RotatedFretboardModal({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  children,
}: RotatedFretboardModalProps) {
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => {
    if (typeof window === 'undefined') return { width: 844, height: 390 };
    return { width: window.innerWidth, height: window.innerHeight };
  });

  useEffect(() => {
    if (!open) return;
    const update = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const needsCssRotation = viewport.height > viewport.width;
  const stageViewport = needsCssRotation
    ? { width: viewport.height, height: viewport.width }
    : { width: viewport.width, height: viewport.height };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[var(--bg-canvas)]"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} 90度横屏指板视图`}
    >
      <div
        className="flex flex-col bg-[var(--bg-canvas)]"
        style={
          needsCssRotation
            ? {
                position: 'fixed',
                top: '50%',
                left: '50%',
                width: `${viewport.height}px`,
                height: `${viewport.width}px`,
                transform: 'translate(-50%, -50%) rotate(90deg)',
              }
            : {
                position: 'fixed',
                inset: 0,
              }
        }
      >
        {/* 极简顶部控制条（无原生 select） */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
          <div className="flex min-w-0 items-baseline gap-2">
            <h2 className="truncate text-sm font-extrabold text-[var(--text-primary)]">{title}</h2>
            {subtitle && (
              <span className="hidden truncate text-xs text-[var(--text-secondary)] sm:inline">
                {subtitle}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
            >
              <X className="h-3.5 w-3.5" />
              <span>退出横屏</span>
            </button>
          </div>
        </header>

        {/* 纯指板主舞台 */}
        <main className="flex flex-1 items-center overflow-hidden px-2.5 py-1.5">
          <div className="w-full">{children(stageViewport)}</div>
        </main>
      </div>
    </div>
  );
}
