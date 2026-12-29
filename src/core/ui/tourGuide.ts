import type { ProficiencyLevel } from '../music/types';
import type { AppTab } from '../../store/useAppStore';
import { createCubicBezier } from './navIndicator';

export const TOUR_MORPH_DURATION_MS = 280;
export const TOUR_MORPH_EASING_POINTS = [0.22, 1, 0.36, 1] as const;
export const TOUR_MORPH_EASE = createCubicBezier(
  TOUR_MORPH_EASING_POINTS[0],
  TOUR_MORPH_EASING_POINTS[1],
  TOUR_MORPH_EASING_POINTS[2],
  TOUR_MORPH_EASING_POINTS[3],
);

export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center';
export type PreferredTourPlacement = Exclude<TourPlacement, 'center'>;

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface SpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  radius: number;
}

export interface PopoverLayout {
  placement: TourPlacement;
  left: number;
  top: number;
  arrowLeft: number | null;
  arrowTop: number | null;
}

export interface TourStepSpec {
  id: string;
  page: AppTab;
  selectors: readonly string[];
  expandCardIds?: readonly string[];
  preferredPlacement?: PreferredTourPlacement;
  title: string;
  description: string;
  tip?: string;
}

export const TOUR_PAGE_LABELS: Record<AppTab, string> = {
  explore: '探索指板',
  practice: '训练工坊',
  analytics: '热力图与设置',
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export function getTourStepsForPage(
  page: AppTab,
  tier: ProficiencyLevel,
): TourStepSpec[] {
  if (page === 'explore') {
    const isBeginner = tier === 'beginner';
    return [
      {
        id: 'explore-nav-tier',
        page: 'explore',
        selectors: ['[data-tour="desktop-nav"]', '[data-tour="mobile-nav"]'],
        preferredPlacement: 'bottom',
        title: '三大工作区与能力档位',
        description: isBeginner
          ? '在这里切换「探索指板」「训练工坊」与「热力图与设置」。新手档已屏蔽复杂术语，后续随时可在顶栏右上角切换到进阶或高阶。'
          : '在这里切换三大工作区。顶栏右上角的「新手 / 进阶 / 高阶」会同步解锁 CAGED、3NPS、教会调式与七和弦等高阶视图。',
        tip: '顶栏右侧「新手 / 进阶 / 高阶」可随时无限制切换',
      },
      {
        id: 'explore-filters',
        page: 'explore',
        selectors: ['[data-tour="explore-filters"]'],
        expandCardIds: ['explore-filters'],
        preferredPlacement: 'bottom',
        title: '调性、音阶与试听控制',
        description: isBeginner
          ? '选择调性根音、常用音阶与音名/简谱标记，点击「试听音阶」或打开「和弦叠加」听出组成音位置。'
          : '自由切换调性、音阶/教会调式与 CAGED / 3NPS 指型体系，并叠加和弦骨架进行分解或扫弦试听。',
        tip: '移动端可收起筛选区，保留单行摘要与快捷试听',
      },
      {
        id: 'explore-fretboard',
        page: 'explore',
        selectors: ['[data-tour="explore-fretboard"]'],
        preferredPlacement: 'top',
        title: '交互式高可读指板',
        description:
          '点击任意品格即刻发声。圆点颜色区分根音、三度、五度与七度，悬停或点击图例可随时查看乐理速解。',
        tip: '手机与平板支持自动/竖屏/横屏及「90°横屏」纯指板浮层',
      },
      {
        id: 'explore-harmony',
        page: 'explore',
        selectors: ['[data-tour="explore-diatonic"]', '[data-tour="explore-theory"]'],
        expandCardIds: ['explore-diatonic', 'explore-theory'],
        preferredPlacement: 'top',
        title: '调内顺阶和弦与乐理速解',
        description: isBeginner
          ? '一键点亮当前调 I–VII 级和弦并轮播常见进行；下方乐理速解卡支持同根音听觉对比。'
          : '查看当前调三和弦/七和弦顺阶推演与进行轮播；下方速解卡支持和弦与调式色彩对比。',
        tip: '每个卡片右上角都支持独立收起，专注指板不挡视野',
      },
      {
        id: 'explore-audio',
        page: 'explore',
        selectors: ['[data-tour="desktop-audio-dock"]', '[data-tour="mobile-audio-btn"]'],
        preferredPlacement: 'top',
        title: '持琴收音、调音表与节拍器',
        description:
          '内置实时吉他拾音与调音表，插入 USB/C 口或 3.5mm 耳机可自动识别设备；右侧集成节拍器与主音量控制。',
        tip: '手机端点击底部「音频」按钮展开完整收音与节拍器抽屉',
      },
    ];
  }

  if (page === 'practice') {
    return [
      {
        id: 'practice-readiness',
        page: 'practice',
        selectors: ['[data-tour="practice-readiness"]'],
        expandCardIds: ['practice-readiness'],
        preferredPlacement: 'bottom',
        title: '当前档位掌握进度',
        description:
          '系统实时追踪你的正确率、练习题数与反应速度里程碑，达标后可一键晋升至更高能力档位。',
        tip: '进度数据离线保存于本地，刷新不丢失',
      },
      {
        id: 'practice-setup-tabs',
        page: 'practice',
        selectors: ['[data-tour="practice-setup-tabs"]'],
        preferredPlacement: 'bottom',
        title: '精选阶梯包与自由定制',
        description:
          '左右点击或横划墨滴指示条即可切换：新手建议直接从精选阶梯包起步，熟悉后可切至自由定制细调参数。',
        tip: '支持键盘方向键与手势横划切换页签',
      },
      {
        id: 'practice-input-mode',
        page: 'practice',
        selectors: ['[data-tour="practice-input-mode"]'],
        preferredPlacement: 'bottom',
        title: '无琴点击 / 持琴麦克风双模式',
        description:
          '没有吉他在手时用「无琴点击」高频刷指板；持琴练习时切到「持琴麦克风」，拨弦即可实时自动判题。',
        tip: '答题页顶部支持调节答对后停留时长（1s / 2.5s / 4s / 手动）',
      },
      {
        id: 'practice-packs',
        page: 'practice',
        selectors: ['[data-tour="practice-packs"]'],
        expandCardIds: ['practice-packs'],
        preferredPlacement: 'top',
        title: '阶梯练习包（含 CAGED 串练）',
        description:
          '每个练习包已按当前档位配好品区与题型，包含同和弦不同 CAGED 把位串练，点击任意卡片立刻开练。',
        tip: '答题中可随时展开两级渐进提示或内联乐理速解卡',
      },
      {
        id: 'practice-smart-focus',
        page: 'practice',
        selectors: ['[data-tour="practice-smart-focus"]'],
        expandCardIds: ['practice-smart-focus'],
        preferredPlacement: 'top',
        title: '智能 SRS 薄弱专攻',
        description:
          '自动结合错误率、反应耗时与遗忘曲线动态加权出题，分别支持无琴刷题专攻与持琴跟练专攻。',
        tip: '练习越多，SRS 专攻越能精准命中你的指板盲区',
      },
    ];
  }

  return [
    {
      id: 'analytics-heatmap',
      page: 'analytics',
      selectors: ['[data-tour="analytics-heatmap"]'],
      expandCardIds: ['analytics-heatmap'],
      preferredPlacement: 'bottom',
      title: '全指板薄弱热力图',
      description:
        '绿色表示已掌握，红色标记高频失误或反应偏慢的盲区；可切换「正确率 / 反应耗时」视图，点击任意品格查明细。',
      tip: '出现红色盲区后，可直接点「专攻红色盲区」定向强化',
    },
    {
      id: 'analytics-diagnostics',
      page: 'analytics',
      selectors: ['[data-tour="analytics-intervals"]', '[data-tour="analytics-sessions"]'],
      expandCardIds: ['analytics-intervals', 'analytics-sessions'],
      preferredPlacement: 'top',
      title: '音程诊断与近期记录',
      description:
        '自动汇总最薄弱的音程关系与近期每轮训练的正确率、耗时与最长连击，量化复盘进步曲线。',
    },
    {
      id: 'analytics-tuning',
      page: 'analytics',
      selectors: ['[data-tour="analytics-tuning"]'],
      expandCardIds: ['analytics-tuning'],
      preferredPlacement: 'top',
      title: '自定义调弦工作室',
      description:
        '支持逐弦升降半音并试听保存（如 Drop D、Open G），保存后立即可在顶栏偏好中切换。',
      tip: '删除自定义调弦采用长按环形确认，防止误触',
    },
    {
      id: 'analytics-backup',
      page: 'analytics',
      selectors: ['[data-tour="analytics-backup"]'],
      expandCardIds: ['analytics-backup'],
      preferredPlacement: 'top',
      title: '本地备份与防误触清空',
      description:
        '所有记录离线存于浏览器 IndexedDB，随时可导出 JSON 备份或跨设备导入恢复；清空全部记录需长按 1.5 秒确认。',
      tip: '随时点击顶栏「?」图标可重看当前页新手引导',
    },
  ];
}

export function computeSpotlightRect(
  targetRect: RectLike,
  viewport: ViewportSize,
  padding = 8,
  radius = 14,
): SpotlightRect {
  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);
  const left = clamp(targetRect.left - padding, 0, safeW);
  const top = clamp(targetRect.top - padding, 0, safeH);
  const right = clamp(targetRect.left + targetRect.width + padding, left, safeW);
  const bottom = clamp(targetRect.top + targetRect.height + padding, top, safeH);
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
    radius,
  };
}

function oppositePlacement(p: PreferredTourPlacement): PreferredTourPlacement {
  if (p === 'bottom') return 'top';
  if (p === 'top') return 'bottom';
  if (p === 'right') return 'left';
  return 'right';
}

export function computePopoverPosition(
  spotlight: SpotlightRect,
  popover: { width: number; height: number },
  viewport: ViewportSize,
  preferred: PreferredTourPlacement = 'bottom',
  gap = 14,
  edgeMargin = 12,
): PopoverLayout {
  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);
  const maxLeft = Math.max(edgeMargin, safeW - popover.width - edgeMargin);
  const maxTop = Math.max(edgeMargin, safeH - popover.height - edgeMargin);

  const space: Record<PreferredTourPlacement, number> = {
    bottom: safeH - spotlight.bottom - edgeMargin,
    top: spotlight.top - edgeMargin,
    right: safeW - spotlight.right - edgeMargin,
    left: spotlight.left - edgeMargin,
  };

  const required: Record<PreferredTourPlacement, number> = {
    bottom: popover.height + gap,
    top: popover.height + gap,
    right: popover.width + gap,
    left: popover.width + gap,
  };

  const baseOrder: PreferredTourPlacement[] = [
    preferred,
    oppositePlacement(preferred),
    'bottom',
    'top',
    'right',
    'left',
  ];
  const order = Array.from(new Set(baseOrder));

  let chosen: TourPlacement | null = null;
  for (const side of order) {
    if (space[side] >= required[side]) {
      chosen = side;
      break;
    }
  }

  if (!chosen) {
    const fallbackCandidates: PreferredTourPlacement[] =
      safeW < 640 ? ['bottom', 'top'] : ['bottom', 'top', 'right', 'left'];
    let bestSide = fallbackCandidates[0];
    for (const side of fallbackCandidates) {
      if (space[side] > space[bestSide]) {
        bestSide = side;
      }
    }
    chosen = bestSide;
  }

  const centerX = spotlight.left + spotlight.width / 2;
  const centerY = spotlight.top + spotlight.height / 2;

  let rawLeft = centerX - popover.width / 2;
  let rawTop = centerY - popover.height / 2;

  if (chosen === 'bottom') {
    rawTop = spotlight.bottom + gap;
  } else if (chosen === 'top') {
    rawTop = spotlight.top - popover.height - gap;
  } else if (chosen === 'right') {
    rawLeft = spotlight.right + gap;
  } else if (chosen === 'left') {
    rawLeft = spotlight.left - popover.width - gap;
  }

  const left = clamp(rawLeft, edgeMargin, maxLeft);
  const top = clamp(rawTop, edgeMargin, maxTop);

  if (chosen === 'bottom' || chosen === 'top') {
    const arrowLeft = clamp(centerX - left, 20, Math.max(20, popover.width - 20));
    return { placement: chosen, left, top, arrowLeft, arrowTop: null };
  }

  if (chosen === 'left' || chosen === 'right') {
    const arrowTop = clamp(centerY - top, 20, Math.max(20, popover.height - 20));
    return { placement: chosen, left, top, arrowLeft: null, arrowTop };
  }

  return { placement: 'center', left, top, arrowLeft: null, arrowTop: null };
}

/**
 * 以中心点为锚同步插值聚光灯矩形（cx, cy, width, height, radius），
 * 避免大转小 / 小转大时出现「先缩放后位移」的割裂感。
 */
export function interpolateSpotlightRect(
  from: SpotlightRect,
  to: SpotlightRect,
  progress: number,
): SpotlightRect {
  const clamped = clamp(progress, 0, 1);
  const t = TOUR_MORPH_EASE(clamped);

  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;
  const toCx = to.left + to.width / 2;
  const toCy = to.top + to.height / 2;

  const cx = fromCx + (toCx - fromCx) * t;
  const cy = fromCy + (toCy - fromCy) * t;
  const width = Math.max(0, from.width + (to.width - from.width) * t);
  const height = Math.max(0, from.height + (to.height - from.height) * t);
  const radius = from.radius + (to.radius - from.radius) * t;
  const left = cx - width / 2;
  const top = cy - height / 2;

  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    radius,
  };
}
