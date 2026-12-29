import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Check, Trash2 } from 'lucide-react';
import {
  HOLD_TO_DELETE_DEFAULTS,
  HOLD_TO_DELETE_SIZES,
  computeHoldBrightness,
  computeRetreatDuration,
  computeRingBox,
  computeRingOffset,
  holdProgress,
  isPointInHoldRect,
  type HoldToDeleteSize,
} from '../../core/ui/holdToDelete';

export interface HoldToDeleteMessages {
  holding: string;
  cancelled: string;
  deleted: string;
}

export interface HoldToDeleteButtonProps {
  size?: HoldToDeleteSize;
  holdMs?: number;
  resetMs?: number;
  ringWidth?: number;
  label?: string;
  deletedLabel?: string;
  ariaLabel?: string;
  messages?: Partial<HoldToDeleteMessages>;
  deleted?: boolean;
  onConfirm?: () => void;
  className?: string;
}

const DEFAULT_MESSAGES: HoldToDeleteMessages = {
  holding: '正在长按确认删除',
  cancelled: '已取消删除',
  deleted: '已完成删除',
};

type ActiveHold =
  | { source: 'pointer'; pointerId: number }
  | { source: 'keyboard'; key: string };

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function HoldToDeleteButton({
  size = 'default',
  holdMs,
  resetMs = HOLD_TO_DELETE_DEFAULTS.resetMs,
  ringWidth,
  label = '按住删除',
  deletedLabel = '已删除',
  ariaLabel,
  messages,
  deleted = false,
  onConfirm,
  className = '',
}: HoldToDeleteButtonProps) {
  const box = HOLD_TO_DELETE_SIZES[size];
  const resolvedHoldMs =
    holdMs ??
    (size === 'compact'
      ? HOLD_TO_DELETE_DEFAULTS.compactHoldMs
      : HOLD_TO_DELETE_DEFAULTS.holdMs);
  const resolvedRingWidth =
    ringWidth ??
    (size === 'compact'
      ? HOLD_TO_DELETE_DEFAULTS.compactRingWidth
      : HOLD_TO_DELETE_DEFAULTS.ringWidth);
  const ringBox = computeRingBox(box, HOLD_TO_DELETE_DEFAULTS.ringOutset);
  const outset = ringBox.outset;

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const ringRef = useRef<SVGRectElement | null>(null);
  const rafRef = useRef(0);
  const startedAtRef = useRef(0);
  const progressRef = useRef(0);
  const activeRef = useRef<ActiveHold | null>(null);
  const completedRef = useRef(false);
  const retreatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmRef = useRef(onConfirm);

  const [holding, setHolding] = useState(false);
  const [status, setStatus] = useState<'idle' | 'holding' | 'cancelled' | 'confirmed'>('idle');

  useEffect(() => {
    confirmRef.current = onConfirm;
  }, [onConfirm]);

  const applyRing = useCallback((progress: number, transitionValue: string) => {
    const el = ringRef.current;
    if (!el) return;
    el.style.transition = transitionValue;
    el.style.strokeDashoffset = String(computeRingOffset(progress));
    el.style.filter = computeHoldBrightness(progress);
  }, []);

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const clearRetreatTimer = useCallback(() => {
    if (retreatTimerRef.current !== null) {
      clearTimeout(retreatTimerRef.current);
      retreatTimerRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    if (!activeRef.current || completedRef.current) return;
    completedRef.current = true;
    activeRef.current = null;
    stopRaf();
    progressRef.current = 1;
    setHolding(false);
    setStatus('confirmed');
    const el = ringRef.current;
    if (el) {
      el.style.transition = '';
      el.style.strokeDashoffset = '0';
      el.style.filter = '';
    }
    confirmRef.current?.();
  }, [stopRaf]);

  const tick = useCallback(
    (now: number) => {
      if (!activeRef.current) return;
      const progress = holdProgress(now - startedAtRef.current, resolvedHoldMs);
      progressRef.current = progress;
      applyRing(progress, 'none');
      if (progress >= 1) {
        finish();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    },
    [applyRing, finish, resolvedHoldMs],
  );

  const start = useCallback(
    (source: ActiveHold) => {
      if (deleted || activeRef.current || completedRef.current) return;
      clearRetreatTimer();
      stopRaf();
      activeRef.current = source;
      progressRef.current = 0;
      setHolding(true);
      setStatus('holding');
      applyRing(0, 'none');
      startedAtRef.current = performance.now();
      rafRef.current = requestAnimationFrame(tick);
    },
    [applyRing, clearRetreatTimer, deleted, stopRaf, tick],
  );

  const cancel = useCallback(() => {
    if (!activeRef.current) return;
    stopRaf();
    activeRef.current = null;
    setHolding(false);
    setStatus('cancelled');
    const shown = progressRef.current;
    progressRef.current = 0;
    clearRetreatTimer();

    const el = ringRef.current;
    if (prefersReducedMotion()) {
      if (el) {
        el.style.transition = '';
        el.style.strokeDashoffset = String(HOLD_TO_DELETE_DEFAULTS.fullOffset);
        el.style.filter = '';
      }
      return;
    }

    const retreatMs = computeRetreatDuration(shown, resetMs);
    if (retreatMs <= 0) {
      if (el) {
        el.style.transition = '';
        el.style.strokeDashoffset = String(HOLD_TO_DELETE_DEFAULTS.fullOffset);
        el.style.filter = '';
      }
      return;
    }

    if (el) {
      el.style.transition = `stroke-dashoffset ${retreatMs}ms linear`;
      el.style.strokeDashoffset = String(HOLD_TO_DELETE_DEFAULTS.fullOffset);
      el.style.filter = '';
    }
    retreatTimerRef.current = setTimeout(() => {
      if (ringRef.current) {
        ringRef.current.style.transition = '';
      }
      retreatTimerRef.current = null;
    }, retreatMs + 40);
  }, [clearRetreatTimer, resetMs, stopRaf]);

  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;

  useEffect(() => {
    stopRaf();
    clearRetreatTimer();
    activeRef.current = null;
    setHolding(false);
    const el = ringRef.current;
    if (deleted) {
      completedRef.current = true;
      progressRef.current = 1;
      setStatus('confirmed');
      if (el) {
        el.style.transition = '';
        el.style.strokeDashoffset = '0';
        el.style.filter = '';
      }
    } else {
      completedRef.current = false;
      progressRef.current = 0;
      setStatus('idle');
      if (el) {
        el.style.transition = '';
        el.style.strokeDashoffset = String(HOLD_TO_DELETE_DEFAULTS.fullOffset);
        el.style.filter = '';
      }
    }
  }, [deleted, resetMs, clearRetreatTimer, stopRaf]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') cancelRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(
    () => () => {
      stopRaf();
      clearRetreatTimer();
      activeRef.current = null;
    },
    [clearRetreatTimer, stopRaf],
  );

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (deleted || completedRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!event.isPrimary) return;
    event.preventDefault();
    buttonRef.current?.focus({ preventScroll: true });
    start({ source: 'pointer', pointerId: event.pointerId });
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const active = activeRef.current;
    if (!active || active.source !== 'pointer' || active.pointerId !== event.pointerId) {
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (
      !isPointInHoldRect(
        { x: event.clientX, y: event.clientY },
        { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
      )
    ) {
      cancelRef.current();
    }
  };

  const handlePointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const active = activeRef.current;
    if (!active || active.source !== 'pointer' || active.pointerId !== event.pointerId) {
      return;
    }
    cancelRef.current();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (deleted) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      if (activeRef.current || completedRef.current) return;
      start({ source: 'keyboard', key: event.key });
      return;
    }
    if (event.key === 'Escape') {
      if (!activeRef.current) return;
      event.preventDefault();
      cancelRef.current();
    }
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    const active = activeRef.current;
    if (!active || active.source !== 'keyboard' || active.key !== event.key) return;
    event.preventDefault();
    cancelRef.current();
  };

  const seconds = (resolvedHoldMs / 1000).toFixed(1);
  const state = deleted ? 'deleted' : holding ? 'holding' : 'idle';
  const accessibleName = deleted
    ? deletedLabel
    : (ariaLabel ?? `${label}，按住 ${seconds} 秒确认`);
  const copy = { ...DEFAULT_MESSAGES, ...messages };
  const statusText =
    status === 'holding'
      ? copy.holding
      : status === 'cancelled'
        ? copy.cancelled
        : status === 'confirmed'
          ? copy.deleted
          : '';

  const visualStyle = deleted
    ? {
        borderColor: 'var(--tone-emerald-border)',
        backgroundColor: 'var(--tone-emerald-bg)',
        color: 'var(--tone-emerald-text)',
      }
    : holding
      ? {
          borderColor: 'var(--hold-delete-holding-border)',
          backgroundColor: 'var(--hold-delete-holding-bg)',
          color: 'var(--hold-delete-holding-text)',
        }
      : {
          borderColor: 'var(--hold-delete-idle-border)',
          backgroundColor: 'var(--hold-delete-idle-bg)',
          color: 'var(--hold-delete-idle-text)',
        };

  return (
    <button
      ref={buttonRef}
      type="button"
      data-state={state}
      aria-label={accessibleName}
      className={`fc-hold-delete-btn relative inline-flex shrink-0 select-none items-center justify-center border font-semibold ${
        size === 'compact' ? 'gap-1.5 px-2.5 text-xs' : 'gap-2 px-3.5 text-sm'
      } ${className}`}
      style={{
        width: box.width,
        height: box.height,
        borderRadius: box.radius,
        ...visualStyle,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={() => cancelRef.current()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <svg
        aria-hidden="true"
        className="fc-hold-delete-svg pointer-events-none absolute"
        style={{
          left: -outset,
          top: -outset,
          width: ringBox.width,
          maxWidth: 'none',
          height: ringBox.height,
          opacity: deleted ? 0 : 1,
          filter: holding ? 'var(--hold-delete-ring-glow)' : 'none',
        }}
        viewBox={`0 0 ${ringBox.width} ${ringBox.height}`}
      >
        <rect
          x={outset}
          y={outset}
          width={box.width}
          height={box.height}
          rx={box.radius}
          fill="none"
          stroke="var(--hold-delete-ring-track)"
          strokeWidth={resolvedRingWidth}
        />
        <rect
          ref={ringRef}
          x={outset}
          y={outset}
          width={box.width}
          height={box.height}
          rx={box.radius}
          fill="none"
          stroke="var(--hold-delete-ring-stroke)"
          strokeWidth={resolvedRingWidth}
          strokeLinecap="round"
          pathLength={HOLD_TO_DELETE_DEFAULTS.fullOffset}
          strokeDasharray={HOLD_TO_DELETE_DEFAULTS.fullOffset}
          style={{ strokeDashoffset: HOLD_TO_DELETE_DEFAULTS.fullOffset }}
        />
      </svg>

      {deleted ? (
        <Check className={size === 'compact' ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} />
      ) : (
        <Trash2 className={size === 'compact' ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} />
      )}
      <span className="truncate">{deleted ? deletedLabel : label}</span>
      {!deleted && (
        <span className="font-mono text-[11px] tabular-nums opacity-75">{seconds}s</span>
      )}
      <span aria-live="polite" className="sr-only">
        {statusText}
      </span>
    </button>
  );
}
