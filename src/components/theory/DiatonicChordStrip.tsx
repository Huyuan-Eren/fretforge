import { Play, Square, Sparkles } from 'lucide-react';
import { CardCollapseButton, useCardCollapsed } from '../ui/CollapsibleCard';
import { NavIndicatorGroup } from '../ui/NavIndicatorGroup';
import { ConceptBadge } from './TheoryGuideCard';
import { isTierUnlocked } from '../../core/music/proficiency';
import type {
  DiatonicChordMode,
  DiatonicScaleContext,
  HarmonicFunction,
  ProficiencyLevel,
  ProgressionPreset,
} from '../../core/music/types';

export interface DiatonicChordStripProps {
  context: DiatonicScaleContext;
  tier: ProficiencyLevel;
  activeDegree: number | null;
  chordMode: DiatonicChordMode;
  presets: ProgressionPreset[];
  selectedPresetId: string;
  isPlayingProgression: boolean;
  activeProgressionStep: number;
  beatsPerChord: 2 | 4;
  bpm: number;
  onSelectDegree: (degreeIndex: number) => void;
  onChangeChordMode: (mode: DiatonicChordMode) => void;
  onSelectPreset: (id: string) => void;
  onChangeBeatsPerChord: (beats: 2 | 4) => void;
  onTogglePlayProgression: () => void;
}

const FUNC_STYLE: Record<HarmonicFunction, { bg: string; border: string; text: string }> = {
  T: {
    bg: 'var(--accent-soft)',
    border: 'var(--accent-border)',
    text: 'var(--accent-text)',
  },
  SD: {
    bg: 'var(--tone-cyan-bg)',
    border: 'var(--tone-cyan-border)',
    text: 'var(--tone-cyan-text)',
  },
  D: {
    bg: 'var(--tone-amber-bg)',
    border: 'var(--tone-amber-border)',
    text: 'var(--tone-amber-text)',
  },
};

export function DiatonicChordStrip({
  context,
  tier,
  activeDegree,
  chordMode,
  presets,
  selectedPresetId,
  isPlayingProgression,
  activeProgressionStep,
  beatsPerChord,
  bpm,
  onSelectDegree,
  onChangeChordMode,
  onSelectPreset,
  onChangeBeatsPerChord,
  onTogglePlayProgression,
}: DiatonicChordStripProps) {
  const { collapsed, toggle: toggleCollapsed } = useCardCollapsed('explore-diatonic', false, true);
  const activeEntry =
    activeDegree !== null ? context.chords.find((c) => c.degreeIndex === activeDegree) ?? null : null;

  const unlockedPresets = presets.filter((p) => isTierUnlocked(p.minTier, tier));
  const visiblePresets = unlockedPresets.length > 0 ? unlockedPresets : presets;
  const activePreset =
    visiblePresets.find((p) => p.id === selectedPresetId) ?? visiblePresets[0] ?? null;

  return (
    <section
      data-tour="explore-diatonic"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-sm sm:p-4"
    >
      {/* 顶栏：标题、母调映射提示、三/七切换、进行轮播控制与收起 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-bold text-[var(--text-primary)]">调内顺阶和弦</h2>
          <span
            className="rounded-lg border px-2 py-0.5 font-mono text-[13px] font-semibold"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {context.keyRootSpec.label} {context.sourceScale.name}
          </span>
          {collapsed && activeEntry && (
            <span
              className="rounded-lg border px-2 py-0.5 font-mono text-[12px] font-bold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent-text)',
              }}
            >
              {activeEntry.roman} · {activeEntry.chordLabel}
            </span>
          )}
          {collapsed && isPlayingProgression && (
            <span
              className="rounded-lg border px-2 py-0.5 text-[12px] font-bold"
              style={{
                backgroundColor: 'var(--tone-emerald-bg)',
                borderColor: 'var(--tone-emerald-border)',
                color: 'var(--tone-emerald-text)',
              }}
            >
              轮播中 ({bpm} BPM)
            </span>
          )}
          {!collapsed && <ConceptBadge conceptKey="diatonic" />}
          {!collapsed && context.isMappedFromParent && context.mappingNotice && (
            <span
              className="rounded-lg border px-2 py-0.5 text-[12px] font-semibold"
              style={{
                backgroundColor: 'var(--tone-amber-bg)',
                borderColor: 'var(--tone-amber-border)',
                color: 'var(--tone-amber-text)',
              }}
            >
              {context.mappingNotice}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!collapsed && tier !== 'beginner' && (
            <NavIndicatorGroup<DiatonicChordMode>
              ariaLabel="和弦类型切换"
              value={chordMode}
              onChange={(id) => onChangeChordMode(id)}
              className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
              items={[
                { id: 'triad', content: '三和弦' },
                { id: 'seventh', content: '七和弦' },
              ]}
              itemClassName={(isActive) =>
                `rounded-lg px-2.5 py-1 text-[13px] font-bold transition ${
                  isActive
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`
              }
            />
          )}

          {!collapsed && visiblePresets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1">
              <select
                aria-label="选择常用和弦进行"
                value={activePreset?.id ?? ''}
                onChange={(e) => onSelectPreset(e.target.value)}
                className="h-8 max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[13px] font-semibold text-[var(--text-primary)] outline-none"
              >
                {visiblePresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.numeralHint})
                  </option>
                ))}
              </select>

              <NavIndicatorGroup<'2' | '4'>
                ariaLabel="每和弦拍数"
                value={String(beatsPerChord) as '2' | '4'}
                onChange={(id) => onChangeBeatsPerChord(Number(id) as 2 | 4)}
                className="flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
                items={[
                  { id: '2', content: '2拍' },
                  { id: '4', content: '4拍' },
                ]}
                itemClassName={(isActive) =>
                  `rounded-md px-2 py-0.5 text-[12px] font-bold tabular-nums transition ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`
                }
              />

              <button
                type="button"
                onClick={onTogglePlayProgression}
                className={`ff-btn-tactile inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-bold tabular-nums ${
                  isPlayingProgression ? 'ff-tone-rose' : 'ff-tone-accent'
                }`}
                style={
                  isPlayingProgression
                    ? {
                        backgroundColor: 'var(--tone-rose-bg)',
                        color: 'var(--tone-rose-text)',
                        border: '1px solid var(--tone-rose-border)',
                      }
                    : {
                        backgroundColor: 'var(--tone-emerald-bg)',
                        color: 'var(--tone-emerald-text)',
                        border: '1px solid var(--tone-emerald-border)',
                      }
                }
              >
                {isPlayingProgression ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>停止</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>轮播 ({bpm} BPM)</span>
                  </>
                )}
              </button>
            </div>
          )}
          <CardCollapseButton collapsed={collapsed} onToggle={toggleCollapsed} />
        </div>
      </div>

      {/* 进行路径预览条 */}
      {!collapsed && activePreset && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="font-semibold text-[var(--text-muted)]">进行路径：</span>
          {activePreset.degrees.map((degIdx, stepIdx) => {
            const entry = context.chords[degIdx];
            if (!entry) return null;
            const isCurrentStep = isPlayingProgression && stepIdx === activeProgressionStep;
            return (
              <span key={`${activePreset.id}-${stepIdx}`} className="inline-flex items-center gap-1.5">
                {stepIdx > 0 && <span className="text-[var(--text-muted)]">→</span>}
                <span
                  className="rounded-md border px-2 py-0.5 font-mono font-bold transition"
                  style={
                    isCurrentStep
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          borderColor: 'var(--accent-primary)',
                          color: '#ffffff',
                        }
                      : {
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  {tier === 'beginner' ? `${entry.degreeNumber}级 ` : `${entry.roman} `}
                  {entry.chordLabel}
                </span>
              </span>
            );
          })}
        </div>
      )}

      {/* 7 格顺阶和弦卡片（手机端单行横向吸附滑动，平板/桌面网格） */}
      {!collapsed && (
      <div className="no-scrollbar mt-2.5 flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 sm:mt-3 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0 lg:grid-cols-7">
        {context.chords.map((entry) => {
          const isActive = activeDegree === entry.degreeIndex;
          const funcStyle = FUNC_STYLE[entry.harmonicFunction];
          const isBeginnerMuted = tier === 'beginner' && entry.isTensionRare && !isActive;

          return (
            <button
              key={`${context.keyRootSpec.id}-${context.sourceScale.id}-${chordMode}-${entry.degreeIndex}`}
              type="button"
              onClick={() => onSelectDegree(entry.degreeIndex)}
              aria-pressed={isActive}
              className={`ff-btn-card group flex min-w-[6.75rem] shrink-0 snap-start flex-col justify-between rounded-xl border p-2.5 text-left sm:min-w-0 ${
                isActive
                  ? 'ring-2 ring-[var(--accent-primary)]/40'
                  : isBeginnerMuted
                    ? 'opacity-70 hover:opacity-100'
                    : 'hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]'
              }`}
              style={
                isActive
                  ? {
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-primary)',
                    }
                  : {
                      backgroundColor: 'var(--bg-inset)',
                      borderColor: 'var(--border-subtle)',
                    }
              }
            >
              {/* 顶部行：级数/罗马数字 + 功能标签 */}
              <div className="flex w-full items-center justify-between gap-1">
                {tier === 'beginner' ? (
                  <>
                    <span className="text-[12px] font-bold text-[var(--text-secondary)]">
                      {entry.degreeNumber}级
                    </span>
                    <span className="font-mono text-[12px] font-semibold text-[var(--text-muted)]">
                      {entry.roman}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className="font-mono text-[13px] font-bold"
                      style={{ color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)' }}
                    >
                      {entry.roman}
                    </span>
                    <span
                      className="rounded border px-1.5 py-0.2 text-[11px] font-bold leading-4"
                      style={{
                        backgroundColor: funcStyle.bg,
                        borderColor: funcStyle.border,
                        color: funcStyle.text,
                      }}
                    >
                      {entry.harmonicFunction}
                    </span>
                  </>
                )}
              </div>

              {/* 中部：和弦名 */}
              <div className="my-1.5 truncate font-mono text-[18px] font-extrabold tracking-tight text-[var(--text-primary)]">
                {entry.chordLabel}
              </div>

              {/* 底部：按档位差异化 */}
              {tier === 'beginner' ? (
                <span
                  className="inline-flex w-fit items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-tight"
                  style={
                    entry.isTensionRare
                      ? {
                          backgroundColor: 'var(--tone-amber-bg)',
                          borderColor: 'var(--tone-amber-border)',
                          color: 'var(--tone-amber-text)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  {entry.beginnerTag}
                </span>
              ) : (
                <div className="flex flex-col gap-1">
                  <span className="truncate font-mono text-[12px] font-medium text-[var(--text-muted)]">
                    {entry.chordNotes.join(' ')}
                  </span>
                  {tier === 'advanced' && entry.containsCharacteristicNote && (
                    <span
                      className="inline-flex w-fit items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold leading-tight"
                      style={{
                        backgroundColor: 'var(--tone-amber-bg)',
                        borderColor: 'var(--tone-amber-border)',
                        color: 'var(--tone-amber-text)',
                      }}
                    >
                      <Sparkles className="h-3 w-3" />
                      含特征音
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
      )}
    </section>
  );
}
