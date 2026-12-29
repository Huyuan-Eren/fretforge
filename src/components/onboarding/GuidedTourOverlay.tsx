import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  TOUR_MORPH_DURATION_MS,
  TOUR_PAGE_LABELS,
  computePopoverPosition,
  computeSpotlightRect,
  getTourStepsForPage,
  interpolateSpotlightRect,
  type PopoverLayout,
  type SpotlightRect,
  type ViewportSize,
} from '../../core/ui/tourGuide';
import { useAppStore } from '../../store/useAppStore';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findVisibleTarget(selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

export function GuidedTourOverlay() {
  const activeTourPage = useAppStore((s) => s.activeTourPage);
  const tier = useAppStore((s) => s.settings.proficiencyLevel);
  const setTourExpandedCards = useAppStore((s) => s.setTourExpandedCards);
  const finishTour = useAppStore((s) => s.finishTour);

  const maskId = useId();
  const titleId = useId();
  const maskHoleRef = useRef<SVGRectElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const directionRef = useRef<1 | -1>(1);
  const activeTargetRef = useRef<HTMLElement | null>(null);
  const currentSpotlightRef = useRef<SpotlightRect | null>(null);
  const morphRafRef = useRef(0);
  const isMorphingRef = useRef(false);

  const steps = useMemo(
    () => (activeTourPage ? getTourStepsForPage(activeTourPage, tier) : []),
    [activeTourPage, tier],
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [viewport, setViewport] = useState<ViewportSize>(() =>
    typeof window === 'undefined'
      ? { width: 1280, height: 800 }
      : { width: window.innerWidth, height: window.innerHeight },
  );
  const [overlayReady, setOverlayReady] = useState(false);
  const [popoverLayout, setPopoverLayout] = useState<PopoverLayout | null>(null);

  const stopMorph = useCallback(() => {
    if (morphRafRef.current) {
      cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = 0;
    }
    isMorphingRef.current = false;
  }, []);

  const applySpotlightDom = useCallback((rect: SpotlightRect) => {
    currentSpotlightRef.current = rect;
    const hole = maskHoleRef.current;
    if (hole) {
      hole.setAttribute('x', String(rect.left));
      hole.setAttribute('y', String(rect.top));
      hole.setAttribute('width', String(rect.width));
      hole.setAttribute('height', String(rect.height));
      hole.setAttribute('rx', String(rect.radius));
      hole.setAttribute('ry', String(rect.radius));
    }
    const ring = ringRef.current;
    if (ring) {
      ring.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
      ring.style.width = `${rect.width}px`;
      ring.style.height = `${rect.height}px`;
      ring.style.borderRadius = `${rect.radius}px`;
    }
  }, []);

  useEffect(() => {
    stopMorph();
    setStepIndex(0);
    directionRef.current = 1;
    currentSpotlightRef.current = null;
    setOverlayReady(false);
    setPopoverLayout(null);
  }, [activeTourPage, stopMorph]);

  useLayoutEffect(() => {
    if (overlayReady && currentSpotlightRef.current) {
      applySpotlightDom(currentSpotlightRef.current);
    }
  }, [overlayReady, viewport, applySpotlightDom]);

  const currentStep = activeTourPage ? steps[stepIndex] ?? null : null;

  const updatePopover = useCallback(
    (spot: SpotlightRect, vp: ViewportSize) => {
      if (!currentStep) return;
      const popRect = popoverRef.current?.getBoundingClientRect();
      const popSize = {
        width: popRect && popRect.width > 0 ? popRect.width : Math.min(344, vp.width - 24),
        height: popRect && popRect.height > 0 ? popRect.height : 210,
      };
      const nextLayout = computePopoverPosition(
        spot,
        popSize,
        vp,
        currentStep.preferredPlacement ?? 'bottom',
        14,
        12,
      );
      setPopoverLayout(nextLayout);
    },
    [currentStep],
  );

  useEffect(() => {
    if (!activeTourPage || !currentStep) {
      stopMorph();
      activeTargetRef.current = null;
      return;
    }

    setTourExpandedCards(currentStep.expandCardIds ?? []);

    let cancelled = false;
    let frame1 = 0;
    let frame2 = 0;
    let resizeObserver: ResizeObserver | null = null;

    const measureLiveTarget = (target: HTMLElement) => {
      const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const nextVp: ViewportSize = { width: vw, height: vh };
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        viewport: nextVp,
        spotlight: computeSpotlightRect(rect, nextVp, 8, 14),
      };
    };

    const runLocate = () => {
      if (cancelled) return;
      const target = findVisibleTarget(currentStep.selectors);
      if (!target) {
        activeTargetRef.current = null;
        stopMorph();
        const nextIdx = stepIndex + directionRef.current;
        if (nextIdx >= 0 && nextIdx < steps.length) {
          setStepIndex(nextIdx);
        } else {
          finishTour(true);
        }
        return;
      }

      activeTargetRef.current = target;
      const prevSpotlight = currentSpotlightRef.current
        ? { ...currentSpotlightRef.current }
        : null;

      const rawRect = target.getBoundingClientRect();
      const topSafe = 72;
      const bottomSafe = (window.innerHeight || 800) - 96;
      const reduced = prefersReducedMotion();
      if (rawRect.top < topSafe || rawRect.bottom > bottomSafe) {
        target.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'center',
          inline: 'nearest',
        });
      }

      const firstMeasure = measureLiveTarget(target);
      if (!firstMeasure) return;

      setViewport(firstMeasure.viewport);
      setOverlayReady(true);
      updatePopover(firstMeasure.spotlight, firstMeasure.viewport);

      stopMorph();
      if (!prevSpotlight || reduced) {
        applySpotlightDom(firstMeasure.spotlight);
      } else {
        const fromRect = prevSpotlight;
        const startedAt = performance.now();
        isMorphingRef.current = true;
        applySpotlightDom(interpolateSpotlightRect(fromRect, firstMeasure.spotlight, 0));

        const tick = (now: number) => {
          if (cancelled) {
            stopMorph();
            return;
          }
          const live = measureLiveTarget(target);
          if (!live) {
            stopMorph();
            return;
          }
          const progress = Math.min(1, Math.max(0, (now - startedAt) / TOUR_MORPH_DURATION_MS));
          applySpotlightDom(interpolateSpotlightRect(fromRect, live.spotlight, progress));
          if (progress >= 1) {
            stopMorph();
            setViewport(live.viewport);
            updatePopover(live.spotlight, live.viewport);
            return;
          }
          morphRafRef.current = requestAnimationFrame(tick);
        };
        morphRafRef.current = requestAnimationFrame(tick);
      }

      const onViewportChange = () => {
        if (cancelled || isMorphingRef.current) return;
        const live = measureLiveTarget(target);
        if (!live) return;
        applySpotlightDom(live.spotlight);
        setViewport(live.viewport);
        updatePopover(live.spotlight, live.viewport);
      };

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(onViewportChange);
        resizeObserver.observe(target);
        if (popoverRef.current) {
          resizeObserver.observe(popoverRef.current);
        }
      }
      window.addEventListener('resize', onViewportChange);
      window.addEventListener('scroll', onViewportChange, { capture: true, passive: true });

      return () => {
        resizeObserver?.disconnect();
        window.removeEventListener('resize', onViewportChange);
        window.removeEventListener('scroll', onViewportChange, { capture: true });
      };
    };

    let detachListeners: (() => void) | undefined;
    frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        detachListeners = runLocate();
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
      stopMorph();
      detachListeners?.();
    };
  }, [
    activeTourPage,
    applySpotlightDom,
    currentStep,
    finishTour,
    setTourExpandedCards,
    stepIndex,
    steps.length,
    stopMorph,
    updatePopover,
  ]);

  // 引导打开与切步后将焦点移入对话气泡
  useEffect(() => {
    if (!activeTourPage || !overlayReady) return;
    popoverRef.current?.focus({ preventScroll: true });
  }, [activeTourPage, stepIndex, overlayReady]);

  // 键盘导航：← / → / Enter / Esc
  useEffect(() => {
    if (!activeTourPage) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishTour(true);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        directionRef.current = 1;
        if (stepIndex < steps.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          finishTour(true);
        }
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (stepIndex > 0) {
          directionRef.current = -1;
          setStepIndex((i) => i - 1);
        }
        return;
      }
      if (event.key === 'Enter') {
        const activeEl = document.activeElement;
        if (
          activeEl &&
          activeEl.tagName === 'BUTTON' &&
          popoverRef.current?.contains(activeEl)
        ) {
          return;
        }
        event.preventDefault();
        directionRef.current = 1;
        if (stepIndex < steps.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          finishTour(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTourPage, finishTour, stepIndex, steps.length]);

  if (!activeTourPage || !currentStep || !overlayReady || !popoverLayout) {
    return null;
  }

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  const enterOffset = (() => {
    if (popoverLayout.placement === 'bottom') return { x: '0px', y: '6px' };
    if (popoverLayout.placement === 'top') return { x: '0px', y: '-6px' };
    if (popoverLayout.placement === 'right') return { x: '6px', y: '0px' };
    if (popoverLayout.placement === 'left') return { x: '-6px', y: '0px' };
    return { x: '0px', y: '6px' };
  })();

  const arrowStyle = (() => {
    if (popoverLayout.placement === 'bottom' && popoverLayout.arrowLeft !== null) {
      return {
        left: popoverLayout.arrowLeft - 6,
        top: -6,
        borderLeft: '1px solid var(--accent-border)',
        borderTop: '1px solid var(--accent-border)',
      };
    }
    if (popoverLayout.placement === 'top' && popoverLayout.arrowLeft !== null) {
      return {
        left: popoverLayout.arrowLeft - 6,
        bottom: -6,
        borderRight: '1px solid var(--accent-border)',
        borderBottom: '1px solid var(--accent-border)',
      };
    }
    if (popoverLayout.placement === 'right' && popoverLayout.arrowTop !== null) {
      return {
        left: -6,
        top: popoverLayout.arrowTop - 6,
        borderLeft: '1px solid var(--accent-border)',
        borderBottom: '1px solid var(--accent-border)',
      };
    }
    if (popoverLayout.placement === 'left' && popoverLayout.arrowTop !== null) {
      return {
        right: -6,
        top: popoverLayout.arrowTop - 6,
        borderRight: '1px solid var(--accent-border)',
        borderTop: '1px solid var(--accent-border)',
      };
    }
    return null;
  })();

  return (
    <div
      className="fixed inset-0 z-[70]"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* 全屏柔暗聚光灯镂空遮罩（与高亮框同帧 rAF 驱动） */}
      <svg
        className="fixed inset-0 h-full w-full"
        width={viewport.width}
        height={viewport.height}
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width={viewport.width} height={viewport.height} fill="white" />
            <rect ref={maskHoleRef} fill="black" />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.width}
          height={viewport.height}
          fill="var(--tour-backdrop)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* 目标高亮琥珀微光框（位置与尺寸由 applySpotlightDom 同帧直写） */}
      <div
        ref={ringRef}
        aria-hidden="true"
        className="fc-tour-spotlight-ring pointer-events-none fixed border-2 border-[var(--accent-primary)]"
        style={{
          boxShadow: 'var(--tour-ring-glow)',
        }}
      />

      {/* 指向气泡对话卡 */}
      <div
        key={`${activeTourPage}-${stepIndex}`}
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="fc-tour-popover-enter fixed z-[71] w-[min(21.5rem,calc(100vw-1.5rem))] rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4 text-left shadow-2xl outline-none"
        style={
          {
            left: popoverLayout.left,
            top: popoverLayout.top,
            '--tour-enter-x': enterOffset.x,
            '--tour-enter-y': enterOffset.y,
          } as CSSProperties
        }
      >
        {arrowStyle && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-3 w-3 rotate-45 bg-[var(--bg-surface)]"
            style={arrowStyle}
          />
        )}

        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent-text)',
            }}
          >
            {TOUR_PAGE_LABELS[activeTourPage]} · {stepIndex + 1} / {steps.length}
          </span>
          <button
            type="button"
            onClick={() => finishTour(true)}
            aria-label="跳过新手引导"
            className="ff-btn-icon inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3
          id={titleId}
          className="mt-2.5 text-base font-extrabold text-[var(--text-primary)]"
        >
          {currentStep.title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          {currentStep.description}
        </p>

        {currentStep.tip && (
          <div
            className="mt-2.5 rounded-xl border px-3 py-1.5 text-xs font-medium leading-relaxed"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent-text)',
            }}
          >
            {currentStep.tip}
          </div>
        )}

        {/* 步骤进度点 */}
        <div className="mt-3.5 flex items-center gap-1.5" aria-hidden="true">
          {steps.map((step, idx) => (
            <span
              key={step.id}
              className="h-1.5 rounded-full transition-all"
              style={{
                width: idx === stepIndex ? '18px' : '6px',
                backgroundColor:
                  idx === stepIndex
                    ? 'var(--accent-primary)'
                    : idx < stepIndex
                      ? 'var(--accent-border)'
                      : 'var(--border-strong)',
              }}
            />
          ))}
        </div>

        {/* 底部操作条 */}
        <div className="mt-3.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => finishTour(true)}
            className="ff-btn-icon rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            跳过引导
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => {
                  directionRef.current = -1;
                  setStepIndex((i) => Math.max(0, i - 1));
                }}
                className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>上一步</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                directionRef.current = 1;
                if (isLast) {
                  finishTour(true);
                } else {
                  setStepIndex((i) => i + 1);
                }
              }}
              className="ff-btn-cta ff-btn-cta-accent ff-tone-accent inline-flex items-center gap-0.5 px-4 py-1.5 text-xs font-bold"
            >
              <span>{isLast ? '完成引导' : '下一步'}</span>
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
