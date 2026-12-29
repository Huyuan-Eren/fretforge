import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, HelpCircle, Volume2, ArrowRight } from 'lucide-react';
import { getChordById, formatChordDisplayName } from '../../core/music/chords';
import { getScaleById } from '../../core/music/scales';
import { degreeToJianpu, mod12, spellChordNotes, spellScaleNotes } from '../../core/music/notes';
import {
  CONCEPT_GLOSSARY,
  describeChordContrastDiff,
  getChordTheoryGuide,
  getContrastChordIdsForTier,
  getContrastScaleIdsForTier,
  getScaleTheoryGuide,
  type ConceptKey,
} from '../../core/music/theoryGuide';
import type {
  ChordId,
  DiatonicChordEntry,
  ProficiencyLevel,
  RootSpec,
  ScaleId,
} from '../../core/music/types';
import { playArpeggio, playChordStrum } from '../../core/audio/karplusStrong';
import { useCardCollapsed } from '../ui/CollapsibleCard';
import { NavIndicatorGroup } from '../ui/NavIndicatorGroup';

export interface TheoryGuideCardProps {
  mode: 'chord' | 'scale';
  rootSpec: RootSpec;
  chordRootSpec?: RootSpec;
  diatonicContext?: {
    keyLabel: string;
    scaleName: string;
    entry: DiatonicChordEntry;
  };
  chordId: ChordId;
  scaleId: ScaleId;
  proficiencyLevel: ProficiencyLevel;
  defaultExpanded?: boolean;
  onModeChange?: (mode: 'chord' | 'scale') => void;
  showModeToggle?: boolean;
  onSelectChord?: (id: ChordId) => void;
  onSelectScale?: (id: ScaleId) => void;
  compact?: boolean;
}

export function TheoryGuideCard({
  mode,
  rootSpec,
  chordRootSpec,
  diatonicContext,
  chordId,
  scaleId,
  proficiencyLevel,
  defaultExpanded,
  onModeChange,
  showModeToggle = false,
  onSelectChord,
  onSelectScale,
  compact = false,
}: TheoryGuideCardProps) {
  const effectiveChordRoot = chordRootSpec ?? rootSpec;
  const showSwitchChord = Boolean(
    onSelectChord && effectiveChordRoot.pitchClass === rootSpec.pitchClass,
  );
  const [localExpanded, setLocalExpanded] = useState<boolean>(
    defaultExpanded !== undefined ? defaultExpanded : proficiencyLevel !== 'advanced',
  );
  const { collapsed: storeCollapsed, toggle: toggleStoreCollapsed } = useCardCollapsed(
    'explore-theory',
    defaultExpanded !== undefined ? !defaultExpanded : proficiencyLevel === 'advanced',
    true,
  );
  const expanded = compact ? localExpanded : !storeCollapsed;
  const toggleExpanded = () => {
    if (compact) {
      setLocalExpanded((v) => !v);
    } else {
      toggleStoreCollapsed();
    }
  };
  const [comparedChordId, setComparedChordId] = useState<ChordId | null>(null);
  const [comparedScaleId, setComparedScaleId] = useState<ScaleId | null>(null);

  useEffect(() => {
    if (!compact) return;
    if (defaultExpanded !== undefined) {
      setLocalExpanded(defaultExpanded);
    } else {
      setLocalExpanded(proficiencyLevel !== 'advanced');
    }
  }, [compact, proficiencyLevel, defaultExpanded]);

  useEffect(() => {
    setComparedChordId(null);
  }, [chordId, effectiveChordRoot.id, proficiencyLevel]);

  useEffect(() => {
    setComparedScaleId(null);
  }, [scaleId, rootSpec.id, proficiencyLevel]);

  const chordDef = getChordById(chordId);
  const chordGuide = getChordTheoryGuide(chordId);
  const chordSpelling = spellChordNotes(effectiveChordRoot, chordDef);
  const contrastChordIds = getContrastChordIdsForTier(chordId, proficiencyLevel);

  const scaleDef = getScaleById(scaleId);
  const scaleGuide = getScaleTheoryGuide(scaleId);
  const scaleSpelling = spellScaleNotes(rootSpec, scaleDef);
  const contrastScaleIds = getContrastScaleIdsForTier(scaleId, proficiencyLevel);

  const playChordById = (targetId: ChordId) => {
    const def = getChordById(targetId);
    const baseMidi = 48 + effectiveChordRoot.pitchClass;
    const midis = def.intervals.map((iv, idx) => {
      if (def.id === 'add9' && idx === def.intervals.length - 1) return baseMidi + iv + 12;
      return baseMidi + iv;
    });
    playChordStrum(midis, 0.56);
    setComparedChordId(targetId);
  };

  const playScaleById = (targetId: ScaleId) => {
    const def = getScaleById(targetId);
    const baseMidi = 48 + rootSpec.pitchClass;
    const midis = [...def.intervals, 12].map((iv) => baseMidi + iv);
    playArpeggio(midis, 165, 0.52);
    setComparedScaleId(targetId);
  };

  const title =
    mode === 'chord'
      ? formatChordDisplayName(effectiveChordRoot.label, chordDef)
      : `${rootSpec.label} ${scaleGuide.plainTitle}`;
  const mood = mode === 'chord' ? chordGuide.mood : scaleGuide.mood;
  const formula = mode === 'chord' ? chordGuide.formulaJianpu : scaleGuide.formulaJianpu;

  const chordDiffs =
    mode === 'chord' && comparedChordId
      ? describeChordContrastDiff(effectiveChordRoot, chordId, comparedChordId)
      : [];

  return (
    <section
      data-tour={compact ? undefined : 'explore-theory'}
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
        compact ? 'p-3 sm:p-4' : 'p-3.5 sm:p-5'
      } shadow-sm`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={toggleExpanded}
          aria-expanded={expanded}
          className="flex flex-1 flex-wrap items-center gap-2.5 text-left"
        >
          <BookOpen className="h-5 w-5 shrink-0" style={{ color: 'var(--tone-cyan-text)' }} />
          <span className="text-base font-bold text-[var(--text-primary)] sm:text-[17px]">
            {title}
          </span>
          <span
            className="rounded-lg px-2 py-0.5 font-mono text-[13px] font-semibold"
            style={{
              backgroundColor: 'var(--tone-cyan-bg)',
              color: 'var(--tone-cyan-text)',
              border: '1px solid var(--tone-cyan-border)',
            }}
          >
            简谱 {formula}
          </span>
          <span
            className="rounded-lg px-2 py-0.5 text-[13px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-text)',
              border: '1px solid var(--accent-border)',
            }}
          >
            {mood}
          </span>
          <span className="ml-auto inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--text-muted)]">
            <span>{expanded ? '收起' : '展开速解'}</span>
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        {showModeToggle && onModeChange && (
          <NavIndicatorGroup<'chord' | 'scale'>
            ariaLabel="乐理速解卡片切换"
            value={mode}
            onChange={(id) => onModeChange(id)}
            className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1 text-[13px]"
            items={[
              { id: 'chord', content: '和弦卡' },
              { id: 'scale', content: '音阶卡' },
            ]}
            itemClassName={(isActive) =>
              `rounded-lg px-3 py-1 font-bold transition ${
                isActive
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`
            }
          />
        )}
      </div>

      {expanded && (
        <div
          className={`mt-4 border-t border-[var(--border-subtle)] pt-4 ${
            compact ? 'space-y-4' : 'grid gap-5 lg:grid-cols-12'
          }`}
        >
          {mode === 'chord' ? (
            <>
              {/* 调内顺阶推导横幅（仅在选中调内级数和弦时显示） */}
              {diatonicContext && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed ${
                    compact ? '' : 'lg:col-span-12'
                  }`}
                  style={{
                    backgroundColor: 'var(--tone-emerald-bg)',
                    borderColor: 'var(--tone-emerald-border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-md px-2 py-0.5 font-mono text-[12px] font-bold"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--tone-emerald-text)',
                        border: '1px solid var(--tone-emerald-border)',
                      }}
                    >
                      {diatonicContext.keyLabel} {diatonicContext.scaleName} ·{' '}
                      {diatonicContext.entry.degreeNumber}级 ({diatonicContext.entry.roman}) ·{' '}
                      {diatonicContext.entry.functionLabel} (
                      {diatonicContext.entry.harmonicFunction})
                    </span>
                    {diatonicContext.entry.containsCharacteristicNote && (
                      <span
                        className="rounded-md px-2 py-0.5 text-[12px] font-bold"
                        style={{
                          backgroundColor: 'var(--tone-amber-bg)',
                          color: 'var(--tone-amber-text)',
                          border: '1px solid var(--tone-amber-border)',
                        }}
                      >
                        含特征音：{diatonicContext.entry.characteristicNoteNames.join(' / ')}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[14px] text-[var(--text-primary)]">
                    {diatonicContext.entry.derivationText}
                  </p>
                </div>
              )}

              {/* 左栏：白话解析与用法 */}
              <div className={compact ? 'space-y-2' : 'space-y-3 lg:col-span-5'}>
                <p className="text-[15px] leading-7 text-[var(--text-primary)]">
                  {chordGuide.summary}
                </p>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">常见用途：</strong>
                  {chordGuide.usage}
                </p>
              </div>

              {/* 右栏：组成音与同根音听觉对比 */}
              <div className={compact ? 'space-y-3' : 'space-y-3.5 lg:col-span-7'}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                    组成音：
                  </span>
                  {chordDef.intervals.map((iv, idx) => {
                    const pc = mod12(effectiveChordRoot.pitchClass + iv);
                    const note = chordSpelling.get(pc) ?? '';
                    const deg = chordDef.degreeLabels[idx];
                    const jianpu = degreeToJianpu(deg);
                    return (
                      <span
                        key={`${deg}-${note}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-sm font-bold"
                        style={
                          deg === 'R'
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                borderColor: 'var(--accent-border)',
                                color: 'var(--accent-text)',
                              }
                            : {
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        <span>{note}</span>
                        <span
                          className="text-[13px] font-semibold"
                          style={{ color: 'var(--tone-cyan-text)' }}
                        >
                          简{jianpu}
                        </span>
                        {deg !== jianpu && (
                          <span className="text-[13px] text-[var(--text-muted)]">{deg}</span>
                        )}
                      </span>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                      同根音听觉对比（点击试听 {effectiveChordRoot.label} 家族差别）
                    </span>
                    {comparedChordId &&
                      comparedChordId !== chordId &&
                      contrastChordIds.includes(comparedChordId) &&
                      showSwitchChord && (
                        <button
                          type="button"
                          onClick={() => onSelectChord?.(comparedChordId)}
                          className="ff-btn-tactile ff-tone-emerald inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[13px] font-bold hover:opacity-90"
                          style={{
                            backgroundColor: 'var(--tone-emerald-bg)',
                            borderColor: 'var(--tone-emerald-border)',
                            color: 'var(--tone-emerald-text)',
                          }}
                        >
                          切换到 {effectiveChordRoot.label}
                          {getChordById(comparedChordId).symbol}{' '}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {contrastChordIds.map((cid) => {
                      const cdef = getChordById(cid);
                      const isCurrent = cid === chordId;
                      const isCompared = cid === comparedChordId;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => playChordById(cid)}
                          className={`ff-btn-chip inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold ${
                            isCompared
                              ? 'ff-tone-cyan'
                              : isCurrent
                                ? 'ff-tone-accent'
                                : 'ff-tone-neutral'
                          }`}
                          style={
                            isCompared
                              ? {
                                  backgroundColor: 'var(--tone-cyan-bg)',
                                  borderColor: 'var(--tone-cyan-border)',
                                  color: 'var(--tone-cyan-text)',
                                }
                              : isCurrent
                                ? {
                                    backgroundColor: 'var(--accent-soft)',
                                    borderColor: 'var(--accent-border)',
                                    color: 'var(--accent-text)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-primary)',
                                  }
                          }
                        >
                          <Volume2 className="h-4 w-4" />
                          <span>
                            {effectiveChordRoot.label}
                            {cdef.symbol}
                          </span>
                          <span className="text-[13px] opacity-80">
                            {cdef.name.replace('和弦', '')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {comparedChordId && chordDiffs.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="font-medium text-[var(--text-secondary)]">
                        {effectiveChordRoot.label}
                        {chordDef.symbol} → {effectiveChordRoot.label}
                        {getChordById(comparedChordId).symbol} 变化：
                      </span>
                      {chordDiffs.map((d) => (
                        <span
                          key={d}
                          className="rounded-lg px-2 py-0.5 font-mono text-[13px] font-semibold"
                          style={{
                            backgroundColor: 'var(--tone-cyan-bg)',
                            color: 'var(--tone-cyan-text)',
                            border: '1px solid var(--tone-cyan-border)',
                          }}
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* 左栏：白话解析与特征音提示 */}
              <div className={compact ? 'space-y-2' : 'space-y-3 lg:col-span-5'}>
                <p className="text-[15px] leading-7 text-[var(--text-primary)]">
                  {scaleGuide.summary}
                </p>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  <strong style={{ color: 'var(--tone-amber-text)' }}>特征音提示：</strong>
                  {scaleGuide.characteristicNoteTip}
                </p>
              </div>

              {/* 右栏：音阶音与同根音调式对比 */}
              <div className={compact ? 'space-y-3' : 'space-y-3.5 lg:col-span-7'}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                    音阶音：
                  </span>
                  {scaleDef.intervals.map((iv, idx) => {
                    const pc = mod12(rootSpec.pitchClass + iv);
                    const note = scaleSpelling.get(pc) ?? '';
                    const deg = scaleDef.degreeLabels[idx];
                    const jianpu = degreeToJianpu(deg);
                    const isChar = scaleDef.characteristicIntervals.includes(iv);
                    return (
                      <span
                        key={`${deg}-${note}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-sm font-bold"
                        style={
                          deg === 'R'
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                borderColor: 'var(--accent-border)',
                                color: 'var(--accent-text)',
                              }
                            : isChar
                              ? {
                                  backgroundColor: 'var(--tone-amber-bg)',
                                  borderColor: 'var(--tone-amber-border)',
                                  color: 'var(--tone-amber-text)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-elevated)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-primary)',
                                }
                        }
                      >
                        <span>{note}</span>
                        <span
                          className="text-[13px] font-semibold"
                          style={{ color: 'var(--tone-cyan-text)' }}
                        >
                          {jianpu}
                        </span>
                      </span>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                      同根音音阶对比（点击试听 {rootSpec.label} 调式听感）
                    </span>
                    {comparedScaleId &&
                      comparedScaleId !== scaleId &&
                      contrastScaleIds.includes(comparedScaleId) &&
                      onSelectScale && (
                      <button
                        type="button"
                        onClick={() => onSelectScale(comparedScaleId)}
                        className="ff-btn-tactile ff-tone-accent inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[13px] font-bold hover:opacity-90"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent-border)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        应用此音阶 <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {contrastScaleIds.map((sid) => {
                      const sdef = getScaleById(sid);
                      const isCurrent = sid === scaleId;
                      const isCompared = sid === comparedScaleId;
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => playScaleById(sid)}
                          className={`ff-btn-chip inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold ${
                            isCompared
                              ? 'ff-tone-cyan'
                              : isCurrent
                                ? 'ff-tone-accent'
                                : 'ff-tone-neutral'
                          }`}
                          style={
                            isCompared
                              ? {
                                  backgroundColor: 'var(--tone-cyan-bg)',
                                  borderColor: 'var(--tone-cyan-border)',
                                  color: 'var(--tone-cyan-text)',
                                }
                              : isCurrent
                                ? {
                                    backgroundColor: 'var(--accent-soft)',
                                    borderColor: 'var(--accent-border)',
                                    color: 'var(--accent-text)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-primary)',
                                  }
                          }
                        >
                          <Volume2 className="h-4 w-4" />
                          <span>{sdef.name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

interface ConceptBadgeProps {
  conceptKey: ConceptKey;
  label?: string;
}

/** 轻量就地术语微词条弹窗触发器 */
export function ConceptBadge({ conceptKey, label }: ConceptBadgeProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const item = CONCEPT_GLOSSARY[conceptKey];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <span className="relative inline-flex items-center" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`查看术语解释：${item.title}`}
        className="ff-btn-icon inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[13px] font-medium hover:bg-[var(--bg-elevated)]"
        style={{ color: 'var(--tone-cyan-text)' }}
      >
        <HelpCircle className="h-3.5 w-3.5" />
        {label && <span>{label}</span>}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-50 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 text-left shadow-2xl sm:absolute sm:inset-x-auto sm:left-0 sm:top-7 sm:w-72 sm:max-w-[calc(100vw-2rem)]">
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-bold" style={{ color: 'var(--tone-cyan-text)' }}>
              {item.title}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ff-btn-icon text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              关闭
            </button>
          </div>
          <p className="mt-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
            {item.shortDesc}
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {item.detail}
          </p>
        </div>
      )}
    </span>
  );
}
