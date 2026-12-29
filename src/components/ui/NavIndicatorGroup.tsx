import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type TransitionEvent,
} from 'react';
import {
  INK_SWIPE_THRESHOLD,
  NAV_INDICATOR_DEFAULTS,
  NAV_INDICATOR_EASING,
  computeIndicatorGeometry,
  computeInkFrame,
  detectWrappedRows,
  type IndicatorGeometry,
} from '../../core/ui/navIndicator';
import type { ClickCoordsLike } from '../../core/ui/themeReveal';

export type NavIndicatorChangeMeta = {
  event?: ClickCoordsLike | null;
  triggerElement?: HTMLElement | null;
};

export interface NavIndicatorOption<T extends string = string> {
  id: T;
  content: ReactNode;
  ariaLabel?: string;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

export interface NavIndicatorGroupProps<T extends string = string> {
  items: readonly NavIndicatorOption<T>[];
  value: T;
  onChange: (id: T, meta?: NavIndicatorChangeMeta) => void;
  ariaLabel: string;
  className?: string;
  itemClassName: (isActive: boolean, item: NavIndicatorOption<T>) => string;
  itemStyle?: (isActive: boolean, item: NavIndicatorOption<T>) => CSSProperties | undefined;
  duration?: number;
  thickness?: number;
  glow?: boolean;
  elastic?: boolean;
  ink?: boolean;
  swipeable?: boolean;
  measureKey?: string | number;
  panelId?: string;
}

const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function NavIndicatorGroup<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  itemClassName,
  itemStyle,
  duration = NAV_INDICATOR_DEFAULTS.duration,
  thickness = NAV_INDICATOR_DEFAULTS.thickness,
  glow = NAV_INDICATOR_DEFAULTS.glow,
  elastic = NAV_INDICATOR_DEFAULTS.elastic,
  ink = NAV_INDICATOR_DEFAULTS.ink,
  swipeable = true,
  measureKey,
  panelId,
}: NavIndicatorGroupProps<T>) {
  const baseId = useId();
  const active = items.some((item) => item.id === value)
    ? value
    : (items[0]?.id ?? value);

  const canSwipe = ink && swipeable;
  const swipeRef = useRef<{ id: number; x: number } | null>(null);
  const swipeCapturedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const suppressResetFrameRef = useRef<number | null>(null);
  const [hovered, setHovered] = useState<T | null>(null);
  const target: T = canSwipe && hovered ? hovered : active;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLSpanElement | null>(null);
  const fillRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const geometryRef = useRef<IndicatorGeometry>({ left: 0, width: 0, top: 0 });
  const activeRef = useRef<T>(target);
  const lastActiveRef = useRef<T | null>(null);
  const animatingRef = useRef(false);
  const frameRef = useRef<number | null>(null);
  const firstMeasureRef = useRef(true);
  const reduced = usePrefersReducedMotion();

  const measure = useCallback(
    (id: T): IndicatorGeometry | null => {
      const item = itemRefs.current.get(id);
      if (!item || (item.offsetWidth === 0 && item.offsetHeight === 0)) {
        return null;
      }
      return computeIndicatorGeometry(
        {
          offsetLeft: item.offsetLeft,
          offsetTop: item.offsetTop,
          offsetWidth: item.offsetWidth,
          offsetHeight: item.offsetHeight,
        },
        { ink, thickness },
      );
    },
    [ink, thickness],
  );

  const isWrapped = useCallback((): boolean => {
    const tops: number[] = [];
    itemRefs.current.forEach((node) => {
      if (node.offsetWidth > 0 || node.offsetHeight > 0) {
        tops.push(node.offsetTop);
      }
    });
    return detectWrappedRows(tops);
  }, []);

  const cancelAnimation = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const settle = useCallback(
    (geometry: IndicatorGeometry) => {
      cancelAnimation();
      const bar = barRef.current;
      const fill = fillRef.current;
      if (!bar) return;
      bar.style.opacity = '1';
      bar.style.setProperty('--ni-left', `${geometry.left}px`);
      bar.style.setProperty('--ni-width', `${geometry.width}px`);
      bar.style.setProperty('--ni-top', `${geometry.top}px`);
      bar.style.left = '';
      bar.style.width = '';
      bar.style.top = '';
      bar.style.transition = '';
      bar.style.transform = '';
      bar.style.transformOrigin = '';
      bar.style.willChange = '';
      if (fill) {
        fill.style.clipPath = '';
      }
      geometryRef.current = geometry;
      animatingRef.current = false;
    },
    [cancelAnimation],
  );

  const startAnimatedMove = useCallback(
    (
      from: { left: number; width: number },
      to: IndicatorGeometry,
      root: HTMLDivElement,
      bar: HTMLSpanElement,
      fill: HTMLSpanElement | null,
      ms: number,
    ) => {
      const baseWidth = Math.max(1, to.width);
      bar.style.opacity = '1';
      bar.style.transition = 'none';
      bar.style.setProperty('--ni-top', `${to.top}px`);
      bar.style.left = '0px';
      bar.style.width = `${baseWidth}px`;
      bar.style.transformOrigin = 'left center';
      bar.style.willChange = 'transform';

      const trackWidth = Math.max(root.clientWidth, root.scrollWidth, to.left + to.width);
      const startedAt = performance.now();
      animatingRef.current = true;

      const paint = (progress: number) => {
        const frame = computeInkFrame({
          fromLeft: from.left,
          fromWidth: from.width,
          toLeft: to.left,
          toWidth: to.width,
          progress,
          trackWidth,
          ink,
          elastic,
        });

        if (ink) {
          bar.style.width = `${frame.width}px`;
          bar.style.transform = `translateX(${frame.left}px)`;
          if (fill) {
            fill.style.clipPath = frame.clipPath ?? '';
          }
          return;
        }

        if (fill) {
          fill.style.clipPath = '';
        }
        bar.style.transform = `translateX(${frame.left}px) scaleX(${Math.max(
          0.001,
          frame.width / baseWidth,
        )})`;
      };

      paint(0);

      const tick = (now: number) => {
        const progress = Math.min(1, Math.max(0, (now - startedAt) / Math.max(1, ms)));
        if (progress >= 1) {
          frameRef.current = null;
          settle(to);
          return;
        }
        paint(progress);
        frameRef.current = requestAnimationFrame(tick);
      };

      frameRef.current = requestAnimationFrame(tick);
    },
    [elastic, ink, settle],
  );

  const itemsSignature = items.map((item) => item.id).join('|');

  useIsomorphicLayoutEffect(() => {
    const bar = barRef.current;
    const root = rootRef.current;
    const fill = fillRef.current;
    const geometry = measure(target);
    activeRef.current = target;
    if (!bar || !root) return;

    if (!geometry) {
      bar.style.opacity = '0';
      return;
    }

    const first = firstMeasureRef.current;
    const selectionChanged = lastActiveRef.current !== target;
    firstMeasureRef.current = false;
    lastActiveRef.current = target;

    const moved =
      Math.abs(geometry.left - geometryRef.current.left) > 0.5 ||
      Math.abs(geometry.width - geometryRef.current.width) > 0.5 ||
      Math.abs(geometry.top - geometryRef.current.top) > 0.5;

    if (first || reduced || isWrapped()) {
      settle(geometry);
      return;
    }

    if (!selectionChanged) {
      if (animatingRef.current && !moved) return;
      settle(geometry);
      return;
    }

    if (!moved) {
      settle(geometry);
      return;
    }

    const rootRect = root.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const visualFrom =
      barRect.width > 0
        ? {
            left: barRect.left - rootRect.left - root.clientLeft + root.scrollLeft,
            width: barRect.width,
          }
        : {
            left: geometryRef.current.left,
            width: geometryRef.current.width,
          };

    if (ink || elastic) {
      cancelAnimation();
      startAnimatedMove(visualFrom, geometry, root, bar, fill, duration);
      geometryRef.current = geometry;
      return;
    }

    cancelAnimation();
    bar.style.opacity = '1';
    bar.style.transform = '';
    bar.style.transformOrigin = '';
    bar.style.willChange = '';
    if (fill) {
      fill.style.clipPath = '';
    }
    bar.style.transition = 'none';
    bar.style.left = `${visualFrom.left}px`;
    bar.style.width = `${visualFrom.width}px`;
    bar.style.setProperty('--ni-top', `${geometry.top}px`);
    void bar.offsetWidth;
    bar.style.transition = `left ${duration}ms ${NAV_INDICATOR_EASING.css}, width ${duration}ms ${NAV_INDICATOR_EASING.css}`;
    bar.style.left = `${geometry.left}px`;
    bar.style.width = `${geometry.width}px`;
    geometryRef.current = geometry;
    animatingRef.current = true;
  }, [
    target,
    ink,
    elastic,
    duration,
    reduced,
    itemsSignature,
    measureKey,
    measure,
    isWrapped,
    settle,
    cancelAnimation,
    startAnimatedMove,
  ]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const remeasure = () => {
      const geometry = measure(activeRef.current);
      if (geometry) {
        firstMeasureRef.current = false;
        settle(geometry);
      }
    };
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(remeasure) : null;
    observer?.observe(root);
    window.addEventListener('resize', remeasure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', remeasure);
    };
  }, [measure, settle]);

  useEffect(() => {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (!fonts) return;
    let disposed = false;
    const remeasure = () => {
      if (disposed) return;
      const geometry = measure(activeRef.current);
      if (geometry) {
        firstMeasureRef.current = false;
        settle(geometry);
      }
    };
    remeasure();
    void fonts.ready.then(remeasure);
    fonts.addEventListener?.('loadingdone', remeasure);
    return () => {
      disposed = true;
      fonts.removeEventListener?.('loadingdone', remeasure);
    };
  }, [measure, settle]);

  useEffect(() => {
    return () => {
      cancelAnimation();
      if (suppressResetFrameRef.current !== null) {
        cancelAnimationFrame(suppressResetFrameRef.current);
        suppressResetFrameRef.current = null;
      }
    };
  }, [cancelAnimation]);

  const cancelSwipe = useCallback(() => {
    swipeRef.current = null;
    swipeCapturedRef.current = false;
    setHovered(null);
  }, []);

  useEffect(() => {
    if (!canSwipe) {
      cancelSwipe();
      return;
    }
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && swipeRef.current) {
        cancelSwipe();
        itemRefs.current.get(active)?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('blur', cancelSwipe);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('blur', cancelSwipe);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [active, canSwipe, cancelSwipe]);

  const handleTransitionEnd = (event: TransitionEvent<HTMLSpanElement>) => {
    if (!animatingRef.current) return;
    if (event.propertyName !== 'left' && event.propertyName !== 'width') return;
    settle(geometryRef.current);
  };

  const select = (id: T, meta?: NavIndicatorChangeMeta) => {
    if (id === active) return;
    onChange(id, meta);
  };

  const swipeTarget = (event: PointerEvent<HTMLDivElement>): T | null => {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    if (!hit) return null;
    for (const item of items) {
      const node = itemRefs.current.get(item.id);
      if (node && (node === hit || node.contains(hit))) {
        return item.id;
      }
    }
    return null;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (swipeRef.current) {
      cancelSwipe();
      if (event.key === 'Escape') {
        itemRefs.current.get(active)?.focus({ preventScroll: true });
        return;
      }
    }
    const last = items.length - 1;
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = index === last ? 0 : index + 1;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = index === 0 ? last : index - 1;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = last;
    } else {
      return;
    }
    if (next < 0 || next === index) return;
    const nextItem = items[next];
    if (!nextItem) return;
    event.preventDefault();
    const nextNode = itemRefs.current.get(nextItem.id) ?? null;
    select(nextItem.id, {
      event: { detail: 0, clientX: 0, clientY: 0 },
      triggerElement: nextNode,
    });
    nextNode?.focus();
  };

  return (
    <div
      ref={rootRef}
      role="tablist"
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      className={['relative', className].filter(Boolean).join(' ')}
      style={canSwipe ? { touchAction: 'pan-y', userSelect: 'none' } : undefined}
      onPointerDown={(event) => {
        if (!canSwipe || !event.isPrimary || event.button !== 0 || swipeRef.current) {
          return;
        }
        swipeRef.current = { id: event.pointerId, x: event.clientX };
        swipeCapturedRef.current = false;
      }}
      onPointerMove={(event) => {
        if (swipeRef.current?.id !== event.pointerId) return;
        if (Math.abs(event.clientX - swipeRef.current.x) >= INK_SWIPE_THRESHOLD) {
          try {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          } catch {
            // Pointer capture may fail if the pointer is already released
          }
          swipeCapturedRef.current = true;
          setHovered(swipeTarget(event));
        } else {
          setHovered(null);
        }
      }}
      onPointerUp={(event) => {
        if (swipeRef.current?.id !== event.pointerId) return;
        const wasSwiped =
          swipeCapturedRef.current ||
          event.currentTarget.hasPointerCapture?.(event.pointerId);
        const hitId = wasSwiped ? swipeTarget(event) : null;
        if (wasSwiped) {
          suppressClickRef.current = true;
          if (suppressResetFrameRef.current !== null) {
            cancelAnimationFrame(suppressResetFrameRef.current);
          }
          suppressResetFrameRef.current = requestAnimationFrame(() => {
            suppressClickRef.current = false;
            suppressResetFrameRef.current = null;
          });
        }
        cancelSwipe();
        if (hitId) {
          const targetNode = itemRefs.current.get(hitId) ?? null;
          select(hitId, {
            event: { detail: 1, clientX: event.clientX, clientY: event.clientY },
            triggerElement: targetNode,
          });
          targetNode?.focus({ preventScroll: true });
        }
      }}
      onPointerCancel={(event) => {
        if (event.pointerId === swipeRef.current?.id) cancelSwipe();
      }}
      onLostPointerCapture={(event) => {
        if (
          event.pointerId === swipeRef.current?.id &&
          event.target === event.currentTarget
        ) {
          cancelSwipe();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          cancelSwipe();
        }
      }}
      onPointerLeave={(event) => {
        if (
          event.pointerId === swipeRef.current?.id &&
          !event.currentTarget.hasPointerCapture?.(event.pointerId)
        ) {
          cancelSwipe();
        }
      }}
    >
      {items.map((item, index) => {
        const isActive = item.id === active;
        const computedClassName = itemClassName(isActive, item);
        const computedStyle = itemStyle ? itemStyle(isActive, item) : item.style;
        return (
          <button
            key={item.id}
            ref={(node) => {
              if (node) itemRefs.current.set(item.id, node);
              else itemRefs.current.delete(item.id);
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={isActive}
            aria-controls={panelId}
            aria-label={item.ariaLabel}
            title={item.title}
            tabIndex={isActive ? 0 : -1}
            data-swipe-preview={hovered === item.id && !isActive ? 'true' : undefined}
            className={['fc-nav-indicator-tab', computedClassName, item.className]
              .filter(Boolean)
              .join(' ')}
            style={computedStyle}
            onClick={(event) => {
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                if (suppressResetFrameRef.current !== null) {
                  cancelAnimationFrame(suppressResetFrameRef.current);
                  suppressResetFrameRef.current = null;
                }
                return;
              }
              select(item.id, {
                event: event.nativeEvent,
                triggerElement: event.currentTarget,
              });
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {item.content}
          </button>
        );
      })}
      <span
        ref={barRef}
        aria-hidden="true"
        data-nav-indicator="true"
        data-ink={ink ? 'true' : undefined}
        className="fc-nav-indicator-bar"
        onTransitionEnd={handleTransitionEnd}
        style={{
          height: ink ? thickness * 4 : thickness,
          borderRadius: ink ? thickness * 2 : thickness,
          filter: glow ? 'var(--nav-ink-glow)' : 'none',
        }}
      >
        <span ref={fillRef} className="fc-nav-indicator-fill" />
      </span>
    </div>
  );
}
