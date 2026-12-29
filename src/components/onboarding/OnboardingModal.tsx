import { Check, X } from 'lucide-react';
import { PROFICIENCY_LEVELS } from '../../core/music/proficiency';
import type { ProficiencyLevel } from '../../core/music/types';

interface OnboardingModalProps {
  onSelect: (level: ProficiencyLevel) => void;
  onDismiss: () => void;
}

export function OnboardingModal({ onSelect, onDismiss }: OnboardingModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="my-auto max-h-[90dvh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="onboarding-title" className="text-2xl font-extrabold text-[var(--text-primary)]">
              选择你的当前吉他阶段
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              不同档位会自动调整界面复杂度、默认题池与乐理速解卡；随时可在顶栏无限制切换。
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="跳过并默认进入新手档"
            className="ff-btn-icon rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:mt-6 sm:grid-cols-3 sm:gap-4">
          {PROFICIENCY_LEVELS.map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => onSelect(lvl.id)}
              className="ff-btn-card flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-left hover:border-[var(--accent-primary)] hover:bg-[var(--bg-elevated)] sm:p-5"
            >
              <span
                className={`inline-flex w-fit rounded-full px-2.5 py-0.5 text-[13px] font-bold ${lvl.badgeClass}`}
              >
                {lvl.label}
              </span>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-primary)]">
                {lvl.summary}
              </p>
              <ul className="mt-4 space-y-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {lvl.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <Check
                      className="mt-1 h-4 w-4 shrink-0"
                      style={{ color: 'var(--tone-emerald-text)' }}
                    />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <span
                className="mt-auto pt-5 text-sm font-bold"
                style={{ color: 'var(--accent-text)' }}
              >
                从此档位开始 →
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
