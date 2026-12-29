import { ChevronDown, ChevronUp } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

/**
 * 统一卡片折叠状态 Hook：
 * - 非专注模式下读写持久化 settings.collapsedCards
 * - 专注模式下读取 focusOverrides（默认收起 collapseInFocus=true 的周边卡片），不污染持久化设置
 */
export function useCardCollapsed(
  cardId: string,
  defaultCollapsed = false,
  collapseInFocus = true,
) {
  const focusMode = useAppStore((s) => s.focusMode);
  const focusOverrides = useAppStore((s) => s.focusOverrides);
  const tourExpandedCards = useAppStore((s) => s.tourExpandedCards);
  const collapsedCards = useAppStore((s) => s.settings.collapsedCards);
  const setCardCollapsed = useAppStore((s) => s.setCardCollapsed);

  const persisted = collapsedCards[cardId];
  const normalCollapsed = persisted !== undefined ? persisted : defaultCollapsed;
  const collapsed = tourExpandedCards[cardId]
    ? false
    : focusMode && collapseInFocus
      ? focusOverrides[cardId] !== undefined
        ? focusOverrides[cardId]
        : true
      : normalCollapsed;

  return {
    collapsed,
    toggle: () => setCardCollapsed(cardId, !collapsed),
    setCollapsed: (next: boolean) => setCardCollapsed(cardId, next),
  };
}

interface CardCollapseButtonProps {
  collapsed: boolean;
  onToggle: () => void;
  labelCollapsed?: string;
  labelExpanded?: string;
  className?: string;
}

/** 统一全站卡片右上角收起/展开按钮 */
export function CardCollapseButton({
  collapsed,
  onToggle,
  labelCollapsed = '展开',
  labelExpanded = '收起',
  className = '',
}: CardCollapseButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      className={`ff-btn-icon inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] ${className}`}
    >
      <span>{collapsed ? labelCollapsed : labelExpanded}</span>
      {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
    </button>
  );
}
