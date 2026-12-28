import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import type { FretPosition, StringIndex, TuningPreset } from '../../core/music/types';
import type { MobileOrientationMode } from '../../core/training/types';
import { formatMidiNoteName, makePositionKey } from '../../core/music/notes';
import { computeScrollLeftForRange, resolveFretboardViewportMode } from './fretboardLayout';

export interface FretboardMarker {
  stringIndex: StringIndex;
  fret: number;
  label: string;
  subLabel?: string;
  fillColor: string;
  textColor?: string;
  /** 外圈高亮（例如和弦骨架） */
  ringColor?: string;
  /** 叠加和弦内音：绘制双层高对比白色光环 */
  isChordTone?: boolean;
  /** 金色特征音光环 */
  isCharacteristic?: boolean;
  /** 是否弱化显示（如把位外音阶） */
  dimmed?: boolean;
  /** 是否强调脉动（如当前题锚点） */
  pulse?: boolean;
  /** 覆盖圆点尺寸倍率 */
  sizeScale?: number;
}

export interface FretboardCellHeat {
  stringIndex: StringIndex;
  fret: number;
  bgColor: string;
  text?: string;
  opacity?: number;
  selected?: boolean;
}

export interface FretboardSVGProps {
  tuning: TuningPreset;
  fretCount: 12 | 15 | 24;
  leftHanded: boolean;
  woodTheme: 'rosewood' | 'maple';
  markers?: FretboardMarker[];
  heatmapCells?: FretboardCellHeat[];
  /** 可选的高亮品区窗口（例如把位聚焦背景） */
  highlightRange?: [number, number] | null;
  /** 手机竖屏聚焦建议品区 */
  focusRange?: [number, number] | null;
  /** 允许点击空白品格 */
  interactive?: boolean;
  /** 答错抖动提示的位置键 */
  errorCellKey?: string | null;
  /** 答对绿闪的位置键 */
  successCellKeys?: string[];
  /** 开放和弦需要静音的弦索引列表（在弦枕处绘制 × 标记） */
  mutedStrings?: StringIndex[];
  /** 持琴大字模式：放大指板高度、圆点与标尺字号 */
  largeDisplay?: boolean;
  /** 移动端横/竖屏显示偏好 */
  orientationMode?: MobileOrientationMode;
  /** 供 90° 横屏浮层传入交换宽高后的虚拟舞台尺寸 */
  stageViewport?: { width: number; height: number };
  /** 是否在指板上方（仅移动端/平板）显示横竖屏切换与 90° 浮层按钮 */
  showOrientationControls?: boolean;
  onChangeOrientationMode?: (mode: MobileOrientationMode) => void;
  onOpenRotatedOverlay?: () => void;
  onCellClick?: (pos: FretPosition) => void;
  /** 显示空弦音名作为弦标签 */
  showOpenStringNames?: boolean;
}

const INLAY_SINGLE = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const INLAY_DOUBLE = new Set([12, 24]);

/** 生成缓动真实比例品距坐标，兼顾低把位拟真与高把位可触控面积 */
function computeFretBoundaries(startFret: number, endFret: number, width: number): number[] {
  const count = endFret - startFret + 1;
  const weights: number[] = [];
  for (let f = startFret; f <= endFret; f++) {
    if (f === 0) weights.push(0.72);
    else weights.push(Math.pow(0.958, f - 1));
  }
  const total = weights.reduce((a, b) => a + b, 0);
  const xs: number[] = [0];
  let acc = 0;
  for (const w of weights) {
    acc += (w / total) * width;
    xs.push(acc);
  }
  // 保证至少有合法边界数组
  if (xs.length !== count + 1) return [0, width];
  return xs;
}

export function FretboardSVG({
  tuning,
  fretCount,
  leftHanded,
  woodTheme,
  markers = [],
  heatmapCells = [],
  highlightRange = null,
  focusRange = null,
  interactive = true,
  errorCellKey = null,
  successCellKeys = [],
  mutedStrings = [],
  largeDisplay = false,
  orientationMode = 'auto',
  stageViewport,
  showOrientationControls = false,
  onChangeOrientationMode,
  onOpenRotatedOverlay,
  onCellClick,
  showOpenStringNames = true,
}: FretboardSVGProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => {
    if (typeof window === 'undefined') return { width: 1280, height: 800 };
    return { width: window.innerWidth, height: window.innerHeight };
  });
  const [windowStart, setWindowStart] = useState(0);

  // 监测视口尺寸，驱动三态指板视窗（手机竖屏局部视窗 / 平板与矮横屏横向滚动 / 桌面全指板）
  useEffect(() => {
    const check = () => {
      if (typeof window === 'undefined') return;
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  const effectiveViewport = stageViewport ?? viewport;
  const layout = useMemo(
    () =>
      resolveFretboardViewportMode(
        effectiveViewport.width,
        effectiveViewport.height,
        fretCount,
        largeDisplay,
        stageViewport ? 'landscape' : orientationMode,
      ),
    [effectiveViewport.width, effectiveViewport.height, fretCount, largeDisplay, stageViewport, orientationMode],
  );
  const isMobilePortrait = layout.mode === 'portrait-window';
  const windowSpan = layout.windowSpan;

  // 当题目或聚焦把位变化时，自动将手机竖屏视窗居中到目标把位
  useEffect(() => {
    if (!focusRange) return;
    const [fMin, fMax] = focusRange;
    const center = Math.round((fMin + fMax) / 2);
    const nextStart = Math.max(0, Math.min(fretCount - windowSpan + 1, center - Math.floor(windowSpan / 2)));
    setWindowStart(nextStart);
  }, [focusRange?.[0], focusRange?.[1], fretCount, windowSpan]);

  const effectiveStart = isMobilePortrait ? Math.max(0, Math.min(Math.max(0, fretCount - windowSpan + 1), windowStart)) : 0;
  const effectiveEnd = isMobilePortrait ? Math.min(fretCount, effectiveStart + windowSpan - 1) : fretCount;
  const visibleFretCount = effectiveEnd - effectiveStart + 1;

  const markerMap = useMemo(() => {
    const m = new Map<string, FretboardMarker>();
    for (const mk of markers) {
      m.set(makePositionKey(mk.stringIndex, mk.fret), mk);
    }
    return m;
  }, [markers]);

  const heatMap = useMemo(() => {
    const m = new Map<string, FretboardCellHeat>();
    for (const hc of heatmapCells) {
      m.set(makePositionKey(hc.stringIndex, hc.fret), hc);
    }
    return m;
  }, [heatmapCells]);

  const successSet = useMemo(() => new Set(successCellKeys), [successCellKeys]);
  const mutedSet = useMemo(() => new Set(mutedStrings), [mutedStrings]);

  // SVG 逻辑坐标系（针对三态视窗自适应）
  const leftPad = 66;
  const rightPad = 20;
  const topPad = 26;
  const bottomPad = 38;
  const boardHeight = layout.boardHeight;
  const svgWidth = layout.svgWidth;
  const boardWidth = svgWidth - leftPad - rightPad;
  const svgHeight = boardHeight + topPad + bottomPad;

  const fretXs = useMemo(
    () => computeFretBoundaries(effectiveStart, effectiveEnd, boardWidth),
    [effectiveStart, effectiveEnd, boardWidth],
  );

  // 横向滚动模式下，切题或切换把位时自动将目标 focusRange 居中
  useEffect(() => {
    if (layout.mode !== 'scrollable-neck' || !focusRange) return;
    const el = scrollContainerRef.current;
    if (!el || typeof el.scrollTo !== 'function') return;
    const targetLeft = computeScrollLeftForRange(
      fretXs,
      effectiveStart,
      focusRange,
      leftPad,
      svgWidth,
      el.scrollWidth,
      el.clientWidth,
      leftHanded,
    );
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
  }, [
    layout.mode,
    focusRange?.[0],
    focusRange?.[1],
    fretXs,
    effectiveStart,
    leftPad,
    svgWidth,
    leftHanded,
  ]);

  // 根据左手镜像将视觉列序号映射为实际品号坐标
  const getCellRect = (fret: number) => {
    const idx = fret - effectiveStart;
    if (!leftHanded) {
      const x1 = leftPad + fretXs[idx];
      const x2 = leftPad + fretXs[idx + 1];
      return { x: x1, w: x2 - x1, cx: (x1 + x2) / 2, isRightEdge: idx === visibleFretCount - 1 };
    }
    // 左手镜像：低品在右侧，高品在左侧，文字保持正向可读
    const mirroredIdx = visibleFretCount - 1 - idx;
    const x1 = leftPad + fretXs[visibleFretCount] - fretXs[idx + 1];
    const w = fretXs[idx + 1] - fretXs[idx];
    return { x: x1, w, cx: x1 + w / 2, isRightEdge: mirroredIdx === visibleFretCount - 1 };
  };

  const stringY = (s: StringIndex) => {
    const spacing = boardHeight / 6;
    return topPad + spacing * (s + 0.5);
  };

  const isMaple = woodTheme === 'maple';
  const nutColor = 'var(--fret-nut)';
  const fretWireColor = isMaple ? '#6b7280' : '#a8a29e';
  const inlayColor = isMaple ? 'rgba(30, 41, 59, 0.32)' : 'rgba(244, 239, 230, 0.2)';

  const jumpPresets = useMemo(() => {
    const presets: Array<{ label: string; start: number }> = [];
    for (let s = 0; s <= Math.max(0, fretCount - windowSpan + 1); s += 4) {
      const e = Math.min(fretCount, s + windowSpan - 1);
      presets.push({ label: `${s}-${e}`, start: s });
    }
    return presets;
  }, [fretCount]);

  return (
    <div ref={containerRef} className="w-full select-none">
      {/* 移动端/平板专属：横竖屏三态切换与 90° 纯指板浮层入口 */}
      {showOrientationControls && (onChangeOrientationMode || onOpenRotatedOverlay) && (
        <div className="mb-2 flex items-center justify-between gap-2 lg:hidden">
          {onChangeOrientationMode ? (
            <div
              className="flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs"
              role="group"
              aria-label="移动端指板方向模式"
            >
              {(
                [
                  { id: 'auto', label: '自动' },
                  { id: 'portrait', label: '竖屏' },
                  { id: 'landscape', label: '横屏' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeOrientationMode(opt.id)}
                  className={`rounded-md px-2 py-1 font-bold transition ${
                    orientationMode === opt.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <span />
          )}

          {onOpenRotatedOverlay && (
            <button
              type="button"
              onClick={onOpenRotatedOverlay}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-bold transition hover:opacity-90"
              style={{ color: 'var(--accent-text)' }}
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>90°横屏</span>
            </button>
          )}
        </div>
      )}

      {/* 手机竖屏智能聚焦控制条 */}
      {isMobilePortrait && (
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px]">
          <button
            type="button"
            aria-label="向左移动把位"
            disabled={effectiveStart <= 0}
            onClick={() => setWindowStart((v) => Math.max(0, v - 2))}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex flex-1 items-center justify-center gap-1 overflow-x-auto">
            {jumpPresets.map((p) => (
              <button
                key={p.start}
                type="button"
                onClick={() => setWindowStart(p.start)}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 font-semibold tabular-nums transition ${
                  effectiveStart === p.start
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="向右移动把位"
            disabled={effectiveEnd >= fretCount}
            onClick={() => setWindowStart((v) => Math.min(fretCount - windowSpan + 1, v + 2))}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className="w-full overflow-x-auto scroll-smooth rounded-2xl border border-[var(--border-subtle)] bg-[var(--fret-frame-bg)] p-2 shadow-sm sm:p-2.5"
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="block h-auto w-full"
          style={layout.minCssWidth !== null ? { minWidth: `${layout.minCssWidth}px` } : undefined}
          role="img"
          aria-label={`吉他指板 ${effectiveStart} 到 ${effectiveEnd} 品`}
        >
          <defs>
            <linearGradient id="wood-rosewood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--wood-rosewood-top)" />
              <stop offset="50%" stopColor="#241712" />
              <stop offset="100%" stopColor="var(--wood-rosewood-bottom)" />
            </linearGradient>
            <linearGradient id="wood-maple" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--wood-maple-top)" />
              <stop offset="50%" stopColor="#b8905a" />
              <stop offset="100%" stopColor="var(--wood-maple-bottom)" />
            </linearGradient>
          </defs>

          {/* 指板木纹主体（从 1 品起算；空弦 0 品区用深色背景区分） */}
          <rect
            x={leftPad}
            y={topPad}
            width={boardWidth}
            height={boardHeight}
            rx={6}
            fill={isMaple ? 'url(#wood-maple)' : 'url(#wood-rosewood)'}
            stroke={isMaple ? '#8a683a' : '#3d2a21'}
            strokeWidth={1.5}
          />

          {/* 空弦区底色遮罩 */}
          {effectiveStart === 0 && (() => {
            const openRect = getCellRect(0);
            return (
              <rect
                x={openRect.x}
                y={topPad}
                width={openRect.w}
                height={boardHeight}
                rx={4}
                fill="var(--fret-open-zone)"
                fillOpacity={0.95}
              />
            );
          })()}

          {/* 高亮把位窗口底带 */}
          {highlightRange && (() => {
            const hStart = Math.max(effectiveStart, highlightRange[0]);
            const hEnd = Math.min(effectiveEnd, highlightRange[1]);
            if (hStart > hEnd) return null;
            const r1 = getCellRect(hStart);
            const r2 = getCellRect(hEnd);
            const x = Math.min(r1.x, r2.x);
            const w = Math.max(r1.x + r1.w, r2.x + r2.w) - x;
            return (
              <rect
                x={x}
                y={topPad}
                width={w}
                height={boardHeight}
                fill="rgba(249, 115, 22, 0.11)"
                stroke="rgba(249, 115, 22, 0.45)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            );
          })()}

          {/* 珍珠贝品记 */}
          {Array.from({ length: visibleFretCount }, (_, i) => effectiveStart + i).map((fret) => {
            if (fret === 0) return null;
            const rect = getCellRect(fret);
            if (INLAY_SINGLE.has(fret)) {
              return (
                <circle
                  key={`inlay-${fret}`}
                  cx={rect.cx}
                  cy={topPad + boardHeight / 2}
                  r={isMobilePortrait ? 9 : 7}
                  fill={inlayColor}
                />
              );
            }
            if (INLAY_DOUBLE.has(fret)) {
              return (
                <g key={`inlay-d-${fret}`}>
                  <circle
                    cx={rect.cx}
                    cy={topPad + boardHeight * 0.3}
                    r={isMobilePortrait ? 8 : 6.5}
                    fill={inlayColor}
                  />
                  <circle
                    cx={rect.cx}
                    cy={topPad + boardHeight * 0.7}
                    r={isMobilePortrait ? 8 : 6.5}
                    fill={inlayColor}
                  />
                </g>
              );
            }
            return null;
          })}

          {/* 热力图底层色块 */}
          {heatmapCells.length > 0 &&
            Array.from({ length: 6 }, (_, s) => s as StringIndex).map((s) =>
              Array.from({ length: visibleFretCount }, (_, i) => effectiveStart + i).map((fret) => {
                const key = makePositionKey(s, fret);
                const heat = heatMap.get(key);
                if (!heat) return null;
                const rect = getCellRect(fret);
                const rowH = boardHeight / 6;
                const y = topPad + rowH * s;
                return (
                  <g key={`heat-${key}`}>
                    <rect
                      x={rect.x + 1.5}
                      y={y + 1.5}
                      width={Math.max(4, rect.w - 3)}
                      height={rowH - 3}
                      rx={4}
                      fill={heat.bgColor}
                      fillOpacity={heat.opacity ?? 0.75}
                      stroke={heat.selected ? '#f8fafc' : 'rgba(255,255,255,0.08)'}
                      strokeWidth={heat.selected ? 2 : 0.6}
                    />
                    {heat.text && (
                      <text
                        x={rect.cx}
                        y={y + rowH / 2 + 4.5}
                        textAnchor="middle"
                        fontSize={isMobilePortrait ? 13 : 12}
                        fontWeight={700}
                        fill="#f8fafc"
                        className="tabular-nums"
                        pointerEvents="none"
                      >
                        {heat.text}
                      </text>
                    )}
                  </g>
                );
              }),
            )}

          {/* 品丝与弦枕 */}
          {Array.from({ length: visibleFretCount }, (_, i) => effectiveStart + i).map((fret) => {
            const rect = getCellRect(fret);
            const wireX = leftHanded ? rect.x : rect.x + rect.w;
            const isNut = fret === 0;
            return (
              <line
                key={`wire-${fret}`}
                x1={wireX}
                y1={topPad}
                x2={wireX}
                y2={topPad + boardHeight}
                stroke={isNut ? nutColor : fretWireColor}
                strokeWidth={isNut ? 5 : 1.7}
                strokeOpacity={isNut ? 0.96 : 0.55}
              />
            );
          })}

          {/* 1–6 弦线（0=最细1弦在最上，5=最粗6弦在最下） */}
          {Array.from({ length: 6 }, (_, s) => s as StringIndex).map((s) => {
            const y = stringY(s);
            const thickness = 1.05 + s * 0.42;
            const labelX = leftPad - 10;
            const openNote = formatMidiNoteName(tuning.stringsMidi[s], false).replace(/\d+$/, '');
            return (
              <g key={`string-${s}`}>
                <line
                  x1={leftPad}
                  y1={y}
                  x2={leftPad + boardWidth}
                  y2={y}
                  stroke={isMaple ? '#334155' : '#cbd5e1'}
                  strokeWidth={thickness}
                  strokeOpacity={s >= 3 ? 0.72 : 0.62}
                />
                {/* 左侧弦号与空弦音名 */}
                <text
                  x={labelX - 2}
                  y={y - (showOpenStringNames ? 2 : -5)}
                  textAnchor="end"
                  fontSize={13.5}
                  fontWeight={700}
                  fill="var(--text-secondary)"
                  className="tabular-nums"
                >
                  {s + 1}弦
                </text>
                {showOpenStringNames && (
                  <text
                    x={labelX - 2}
                    y={y + 13}
                    textAnchor="end"
                    fontSize={12}
                    fontWeight={700}
                    fill="var(--accent-text)"
                  >
                    {openNote}
                  </text>
                )}
              </g>
            );
          })}

          {/* 底部品号标尺 */}
          {Array.from({ length: visibleFretCount }, (_, i) => effectiveStart + i).map((fret) => {
            const rect = getCellRect(fret);
            const emphasized = INLAY_SINGLE.has(fret) || INLAY_DOUBLE.has(fret) || fret === 0;
            return (
              <text
                key={`fret-num-${fret}`}
                x={rect.cx}
                y={topPad + boardHeight + 24}
                textAnchor="middle"
                fontSize={13.5}
                fontWeight={emphasized ? 700 : 500}
                fill={emphasized ? 'var(--text-primary)' : 'var(--text-muted)'}
                className="tabular-nums"
              >
                {fret === 0 ? '空' : fret}
              </text>
            );
          })}

          {/* 交互热区 & 音符标记层 */}
          {Array.from({ length: 6 }, (_, s) => s as StringIndex).map((s) => {
            const cy = stringY(s);
            const rowH = boardHeight / 6;
            return Array.from({ length: visibleFretCount }, (_, i) => effectiveStart + i).map(
              (fret) => {
                const key = makePositionKey(s, fret);
                const rect = getCellRect(fret);
                const marker = markerMap.get(key);
                const isErr = errorCellKey === key;
                const isOk = successSet.has(key);
                const baseR = Math.min(
                  rowH * 0.41,
                  rect.w * 0.4,
                  isMobilePortrait ? 18.5 : largeDisplay ? 20 : 18,
                );
                const radius = baseR * (marker?.sizeScale ?? 1);
                const midi = tuning.stringsMidi[s] + fret;
                const pos: FretPosition = {
                  stringIndex: s,
                  fret,
                  midi,
                  pitchClass: (((midi % 12) + 12) % 12) as FretPosition['pitchClass'],
                };

                return (
                  <g
                    key={`cell-${key}`}
                    onClick={() => interactive && onCellClick?.(pos)}
                    style={{ cursor: interactive ? 'pointer' : 'default' }}
                    className={isErr ? 'animate-shake' : undefined}
                    data-cell-key={key}
                  >
                    {/* 大面积透明点击热区 */}
                    <rect
                      x={rect.x}
                      y={cy - rowH / 2}
                      width={rect.w}
                      height={rowH}
                      fill="transparent"
                    />

                    {/* 答错红闪提示 */}
                    {isErr && (
                      <circle
                        cx={rect.cx}
                        cy={cy}
                        r={baseR + 3}
                        fill="rgba(239, 68, 68, 0.32)"
                        stroke="#ef4444"
                        strokeWidth={2}
                      />
                    )}

                    {/* 答对绿闪外圈 */}
                    {isOk && (
                      <circle
                        cx={rect.cx}
                        cy={cy}
                        r={baseR + 4}
                        fill="rgba(16, 185, 129, 0.25)"
                        stroke="#10b981"
                        strokeWidth={2.2}
                      />
                    )}

                    {/* 音符/度数圆点标记 */}
                    {marker && (
                      <g opacity={marker.dimmed ? 0.24 : 1}>
                        {marker.isChordTone && (
                          <>
                            <circle
                              cx={rect.cx}
                              cy={cy}
                              r={radius + 5.5}
                              fill="none"
                              stroke="rgba(255, 255, 255, 0.34)"
                              strokeWidth={3.5}
                            />
                            <circle
                              cx={rect.cx}
                              cy={cy}
                              r={radius + 2.5}
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth={2.8}
                            />
                          </>
                        )}
                        {marker.isCharacteristic && (
                          <circle
                            cx={rect.cx}
                            cy={cy}
                            r={radius + 4}
                            fill="none"
                            stroke="var(--note-char-ring)"
                            strokeWidth={2}
                          />
                        )}
                        {!marker.isChordTone && marker.ringColor && (
                          <circle
                            cx={rect.cx}
                            cy={cy}
                            r={radius + 2.5}
                            fill="none"
                            stroke={marker.ringColor}
                            strokeWidth={2.2}
                          />
                        )}
                        <circle
                          cx={rect.cx}
                          cy={cy}
                          r={radius}
                          fill={marker.fillColor}
                          stroke={marker.pulse ? '#fef08a' : 'rgba(15, 23, 42, 0.65)'}
                          strokeWidth={marker.pulse ? 2.5 : 1.2}
                        />
                        <text
                          x={rect.cx}
                          y={marker.subLabel ? cy - 1.5 : cy + 4.5}
                          textAnchor="middle"
                          fontSize={
                            marker.subLabel
                              ? Math.max(10.5, radius * 0.66)
                              : marker.label.length >= 3
                                ? Math.max(10.5, radius * 0.62)
                                : Math.max(12, radius * 0.78)
                          }
                          fontWeight={800}
                          fill={marker.textColor ?? '#ffffff'}
                          pointerEvents="none"
                        >
                          {marker.label}
                        </text>
                        {marker.subLabel && (
                          <text
                            x={rect.cx}
                            y={cy + Math.max(9.5, radius * 0.62)}
                            textAnchor="middle"
                            fontSize={Math.max(9.5, radius * 0.52)}
                            fontWeight={700}
                            fill="rgba(255,255,255,0.92)"
                            pointerEvents="none"
                          >
                            {marker.subLabel}
                          </text>
                        )}
                      </g>
                    )}
                  </g>
                );
              },
            );
          })}

          {/* 顶层静音弦 × 标记（确保永远位于圆点上方不被遮挡） */}
          {effectiveStart === 0 &&
            mutedStrings.length > 0 &&
            Array.from({ length: 6 }, (_, s) => s as StringIndex).map((s) => {
              if (!mutedSet.has(s)) return null;
              const y = stringY(s);
              const nutRect = getCellRect(0);
              const muteX = leftHanded ? nutRect.cx + 10 : nutRect.cx;
              return (
                <g key={`muted-${s}`} pointerEvents="none">
                  <circle
                    cx={muteX}
                    cy={y}
                    r={11.5}
                    fill="var(--fret-open-zone)"
                    stroke="#fb7185"
                    strokeWidth={1.8}
                  />
                  <text
                    x={muteX}
                    y={y + 5.5}
                    textAnchor="middle"
                    fontSize={15}
                    fontWeight={900}
                    fill="#fb7185"
                  >
                    ×
                  </text>
                </g>
              );
            })}
        </svg>
      </div>
    </div>
  );
}
