import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Upload, Plus, Volume2, Zap, History } from 'lucide-react';
import { FretboardSVG, type FretboardCellHeat } from '../components/fretboard/FretboardSVG';
import { RotatedFretboardModal } from '../components/fretboard/RotatedFretboardModal';
import { CardCollapseButton, useCardCollapsed } from '../components/ui/CollapsibleCard';
import { HoldToDeleteButton } from '../components/ui/HoldToDeleteButton';
import { NavIndicatorGroup } from '../components/ui/NavIndicatorGroup';
import { applyMobileOrientation } from '../core/ui/orientation';
import { formatMidiNoteName } from '../core/music/notes';
import { createCustomTuning, getTuningSummary } from '../core/music/tunings';
import type { FretPosition, StringIndex } from '../core/music/types';
import type { MobileOrientationMode } from '../core/training/types';
import { playPluckedNote } from '../core/audio/karplusStrong';
import {
  buildFretboardHeatmap,
  buildIntervalHeatmap,
  summarizeWeakCells,
} from '../core/training/heatmap';
import { buildSmartFocusConfig } from '../core/training/generator';
import { exportBackupJson } from '../core/training/storage';
import { useAppStore } from '../store/useAppStore';

type HeatMode = 'accuracy' | 'speed';

export function AnalyticsView() {
  const settings = useAppStore((s) => s.settings);
  const memoryStats = useAppStore((s) => s.memoryStats);
  const sessions = useAppStore((s) => s.sessions);
  const customTunings = useAppStore((s) => s.customTunings);
  const getCurrentTuning = useAppStore((s) => s.getCurrentTuning);
  const addCustomTuning = useAppStore((s) => s.addCustomTuning);
  const removeCustomTuning = useAppStore((s) => s.removeCustomTuning);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setOrientationHint = useAppStore((s) => s.setOrientationHint);
  const updateDrillConfig = useAppStore((s) => s.updateDrillConfig);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const resetPracticeData = useAppStore((s) => s.resetPracticeData);
  const getPersistedSnapshot = useAppStore((s) => s.getPersistedSnapshot);
  const applyImportedBackup = useAppStore((s) => s.applyImportedBackup);

  const tuning = getCurrentTuning();
  const tier = settings.proficiencyLevel;
  const [heatMode, setHeatMode] = useState<HeatMode>('accuracy');
  const [selectedCell, setSelectedCell] = useState<{ stringIndex: StringIndex; fret: number } | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);
  const resetDoneTimerRef = useRef<number | null>(null);
  const [rotatedOpen, setRotatedOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (resetDoneTimerRef.current !== null) {
        window.clearTimeout(resetDoneTimerRef.current);
      }
    };
  }, []);

  const handleConfirmReset = () => {
    void resetPracticeData();
    setResetDone(true);
    setBackupMessage('已清空全部训练记录。');
    if (resetDoneTimerRef.current !== null) {
      window.clearTimeout(resetDoneTimerRef.current);
    }
    resetDoneTimerRef.current = window.setTimeout(() => {
      setResetDone(false);
      resetDoneTimerRef.current = null;
    }, 2400);
  };

  const beginnerTipCard = useCardCollapsed('analytics-beginner-tip', false, true);
  const heatmapCard = useCardCollapsed('analytics-heatmap', false, false);
  const intervalsCard = useCardCollapsed('analytics-intervals', false, true);
  const sessionsCard = useCardCollapsed('analytics-sessions', false, true);
  const tuningCard = useCardCollapsed('analytics-tuning', tier === 'beginner', true);
  const backupCard = useCardCollapsed('analytics-backup', false, true);

  const handleChangeOrientation = async (mode: MobileOrientationMode) => {
    updateSettings({ mobileOrientation: mode });
    const res = await applyMobileOrientation(mode);
    setOrientationHint(res.notice ?? null);
  };

  const [newTuningName, setNewTuningName] = useState('');
  const [draftMidis, setDraftMidis] = useState<[number, number, number, number, number, number]>([
    ...tuning.stringsMidi,
  ]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const heatmap = useMemo(
    () => buildFretboardHeatmap(memoryStats, settings.fretCount),
    [memoryStats, settings.fretCount],
  );
  const intervalHeat = useMemo(() => buildIntervalHeatmap(memoryStats), [memoryStats]);
  const weakCells = useMemo(() => summarizeWeakCells(heatmap, 8), [heatmap]);

  const heatOverlay = useMemo<FretboardCellHeat[]>(() => {
    const list: FretboardCellHeat[] = [];
    for (const row of heatmap) {
      for (const cell of row) {
        if (cell.attempts === 0) continue;
        let bgColor = '#57534e';
        let text = '';
        if (heatMode === 'accuracy') {
          const pct = Math.round(cell.accuracy * 100);
          text = `${pct}%`;
          if (cell.level === 'weak') bgColor = '#dc2626';
          else if (cell.level === 'mastered') bgColor = '#059669';
          else bgColor = '#d97706';
        } else {
          text = cell.avgResponseMs >= 1000 ? `${(cell.avgResponseMs / 1000).toFixed(1)}s` : `${cell.avgResponseMs}`;
          if (cell.avgResponseMs > 3500) bgColor = '#dc2626';
          else if (cell.avgResponseMs <= 1800) bgColor = '#059669';
          else bgColor = '#d97706';
        }
        list.push({
          stringIndex: cell.stringIndex,
          fret: cell.fret,
          bgColor,
          text,
          opacity: 0.82,
          selected: selectedCell?.stringIndex === cell.stringIndex && selectedCell?.fret === cell.fret,
        });
      }
    }
    return list;
  }, [heatmap, heatMode, selectedCell]);

  const selectedDatum = selectedCell ? heatmap[selectedCell.stringIndex]?.[selectedCell.fret] : null;

  const handleCellClick = (pos: FretPosition) => {
    setSelectedCell({ stringIndex: pos.stringIndex, fret: pos.fret });
    void playPluckedNote(pos.midi, { velocity: 0.5 });
  };

  const handleTargetWeakCells = () => {
    const current = useAppStore.getState().drillConfig;
    updateDrillConfig(buildSmartFocusConfig(memoryStats, current, undefined, tier));
    setActiveTab('practice');
  };

  const handleExport = () => {
    const json = exportBackupJson(getPersistedSnapshot());
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fretforge-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('已导出 JSON 备份文件。');
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      applyImportedBackup(text);
      setBackupMessage('备份导入成功，数据已同步至本地存储。');
    } catch (err) {
      setBackupMessage(err instanceof Error ? err.message : '导入失败。');
    }
  };

  const handleSaveCustomTuning = () => {
    const preset = createCustomTuning(newTuningName || '自定义调弦', draftMidis);
    addCustomTuning(preset);
    updateSettings({ currentTuningId: preset.id });
    setNewTuningName('');
    setBackupMessage(`已保存并切换至调弦：${preset.name}`);
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {tier === 'beginner' && (
        <div
          className="rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed sm:px-5 sm:py-3"
          style={{
            backgroundColor: 'var(--tone-emerald-bg)',
            borderColor: 'var(--tone-emerald-border)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <strong style={{ color: 'var(--tone-emerald-text)' }}>新手读图提示</strong>
            <CardCollapseButton
              collapsed={beginnerTipCard.collapsed}
              onToggle={beginnerTipCard.toggle}
            />
          </div>
          {!beginnerTipCard.collapsed && (
            <p className="mt-1">
              去「训练工坊」完成几轮练习后，这里会自动亮起颜色——
              <strong style={{ color: 'var(--tone-emerald-text)' }}> 绿色</strong>代表已熟记，
              <strong style={{ color: 'var(--tone-amber-text)' }}> 黄色</strong>代表还需巩固，
              <strong style={{ color: 'var(--tone-rose-text)' }}> 红色</strong>代表容易错或反应慢。
            </p>
          )}
        </div>
      )}

      {/* 全指板热力图 */}
      <section
        data-tour="analytics-heatmap"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-sm sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">全指板薄弱热力图</h2>
            {!heatmapCard.collapsed && (
              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                红色为高频错误 / 慢反应盲区，绿色为已掌握；点击任意格查看详细统计
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!heatmapCard.collapsed && (
            <>
            <NavIndicatorGroup<HeatMode>
              ariaLabel="热力图视图切换"
              value={heatMode}
              onChange={(id) => setHeatMode(id)}
              className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1 text-sm"
              items={[
                { id: 'accuracy', content: '正确率视图' },
                { id: 'speed', content: '反应耗时视图' },
              ]}
              itemClassName={(isActive) =>
                `rounded-lg px-3 py-1 font-bold transition ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`
              }
            />
            {weakCells.length > 0 && (
              <button
                type="button"
                onClick={handleTargetWeakCells}
                className="ff-btn-cta ff-tone-rose inline-flex items-center gap-1.5 border px-4 py-2 text-sm font-bold hover:opacity-95"
                style={{
                  backgroundColor: 'var(--tone-rose-bg)',
                  borderColor: 'var(--tone-rose-border)',
                  color: 'var(--tone-rose-text)',
                }}
              >
                <Zap className="h-4 w-4" /> 专攻红色盲区
              </button>
            )}
            </>
            )}
            <CardCollapseButton collapsed={heatmapCard.collapsed} onToggle={heatmapCard.toggle} />
          </div>
        </div>

        {!heatmapCard.collapsed && (
        <div className="mt-4">
        <FretboardSVG
          tuning={tuning}
          fretCount={settings.fretCount}
          leftHanded={settings.leftHanded}
          woodTheme={settings.woodTheme}
          heatmapCells={heatOverlay}
          largeDisplay={settings.fontScale === 'large'}
          orientationMode={settings.mobileOrientation}
          showOrientationControls
          onChangeOrientationMode={(mode) => void handleChangeOrientation(mode)}
          onOpenRotatedOverlay={() => setRotatedOpen(true)}
          onCellClick={handleCellClick}
        />

        {selectedDatum && (
          <div className="mt-4 flex flex-wrap items-center gap-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-2.5 text-sm tabular-nums">
            <span className="font-bold text-[var(--text-primary)]">
              {selectedDatum.stringIndex + 1}弦 {selectedDatum.fret}品（
              {formatMidiNoteName(tuning.stringsMidi[selectedDatum.stringIndex] + selectedDatum.fret)}）
            </span>
            <span className="text-[var(--text-secondary)]">尝试次数：{selectedDatum.attempts}</span>
            <span className="font-semibold" style={{ color: 'var(--tone-emerald-text)' }}>
              正确率：{selectedDatum.attempts > 0 ? `${Math.round(selectedDatum.accuracy * 100)}%` : '未练习'}
            </span>
            <span className="font-semibold" style={{ color: 'var(--tone-cyan-text)' }}>
              平均耗时：{selectedDatum.attempts > 0 ? `${selectedDatum.avgResponseMs}ms` : '--'}
            </span>
          </div>
        )}
        </div>
        )}
      </section>

      {/* 12 音程掌握度矩阵 */}
      <section
        data-tour="analytics-intervals"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-sm sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--text-primary)]">12 音程掌握度矩阵</h3>
          <CardCollapseButton
            collapsed={intervalsCard.collapsed}
            onToggle={intervalsCard.toggle}
          />
        </div>
        {!intervalsCard.collapsed && (
        <div className="mt-3.5 grid grid-cols-3 gap-2.5 sm:grid-cols-6 lg:grid-cols-12">
          {intervalHeat.map((iv) => (
            <div
              key={iv.semitones}
              className="rounded-xl border p-2.5 text-center"
              style={
                iv.level === 'weak'
                  ? {
                      backgroundColor: 'var(--tone-rose-bg)',
                      borderColor: 'var(--tone-rose-border)',
                    }
                  : iv.level === 'mastered'
                    ? {
                        backgroundColor: 'var(--tone-emerald-bg)',
                        borderColor: 'var(--tone-emerald-border)',
                      }
                    : iv.level === 'learning'
                      ? {
                          backgroundColor: 'var(--tone-amber-bg)',
                          borderColor: 'var(--tone-amber-border)',
                        }
                      : {
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-subtle)',
                        }
              }
            >
              <div className="text-base font-extrabold text-[var(--text-primary)]">{iv.short}</div>
              <div className="text-[13px] text-[var(--text-secondary)]">{iv.chineseName}</div>
              <div className="mt-1 font-mono text-[13px] font-bold tabular-nums text-[var(--text-primary)]">
                {iv.attempts > 0 ? `${Math.round(iv.accuracy * 100)}%` : '--'}
              </div>
            </div>
          ))}
        </div>
        )}
      </section>

      {/* 近期训练记录 & 自定义调弦编辑器 */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section
          data-tour="analytics-sessions"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-sm sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <History className="h-4.5 w-4.5" style={{ color: 'var(--tone-cyan-text)' }} /> 最近训练记录
            </h3>
            <CardCollapseButton
              collapsed={sessionsCard.collapsed}
              onToggle={sessionsCard.toggle}
            />
          </div>
          {!sessionsCard.collapsed && (
          <div className="mt-3.5">
          {sessions.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">
              暂无训练记录，去「训练工坊」完成第一轮。
            </p>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {sessions.slice(0, 15).map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-sm tabular-nums sm:px-4 sm:py-2.5"
                >
                  <div>
                    <span className="font-bold text-[var(--text-primary)]">
                      {s.category === 'note'
                        ? '单音'
                        : s.category === 'interval'
                          ? '音程'
                          : s.category === 'chord'
                            ? '和弦'
                            : '音阶'}
                    </span>
                    <span className="ml-2.5 text-[13px] text-[var(--text-muted)]">
                      {s.inputMode === 'mic' ? '持琴' : '点击'} ·{' '}
                      {new Date(s.timestamp).toLocaleString('zh-CN', {
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-3.5">
                    <span className="font-bold" style={{ color: 'var(--tone-emerald-text)' }}>
                      {Math.round((s.correctCount / Math.max(1, s.totalQuestions)) * 100)}%
                    </span>
                    <span className="font-mono text-[13px]" style={{ color: 'var(--tone-cyan-text)' }}>
                      {s.avgResponseMs}ms
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
          )}
        </section>

        {/* 自定义调弦编辑器 */}
        <section
          data-tour="analytics-tuning"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-sm sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              自定义调弦预设编辑器
              {tier === 'beginner' && (
                <span className="ml-2 text-[13px] font-normal text-[var(--text-muted)]">
                  （进阶功能）
                </span>
              )}
            </h3>
            <CardCollapseButton collapsed={tuningCard.collapsed} onToggle={tuningCard.toggle} />
          </div>

          {!tuningCard.collapsed && (
            <div className="mt-4">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {([5, 4, 3, 2, 1, 0] as StringIndex[]).map((sIdx) => {
                  const midi = draftMidis[sIdx];
                  return (
                    <div
                      key={sIdx}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 text-center"
                    >
                      <div className="text-[13px] font-medium text-[var(--text-secondary)]">
                        {sIdx + 1}弦
                      </div>
                      <div
                        className="my-1 font-mono text-base font-bold"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        {formatMidiNoteName(midi)}
                      </div>
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...draftMidis] as [
                              number,
                              number,
                              number,
                              number,
                              number,
                              number,
                            ];
                            next[sIdx] = Math.max(28, next[sIdx] - 1);
                            setDraftMidis(next);
                            void playPluckedNote(next[sIdx]);
                          }}
                          className="ff-btn-icon rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-sm font-bold text-[var(--text-primary)] hover:opacity-85"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => void playPluckedNote(midi)}
                          aria-label={`试听${sIdx + 1}弦`}
                          className="ff-btn-icon rounded-md bg-[var(--bg-elevated)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...draftMidis] as [
                              number,
                              number,
                              number,
                              number,
                              number,
                              number,
                            ];
                            next[sIdx] = Math.min(76, next[sIdx] + 1);
                            setDraftMidis(next);
                            void playPluckedNote(next[sIdx]);
                          }}
                          className="ff-btn-icon rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-sm font-bold text-[var(--text-primary)] hover:opacity-85"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex gap-2.5">
                <input
                  type="text"
                  placeholder="输入调弦名称（如 Open G）"
                  value={newTuningName}
                  onChange={(e) => setNewTuningName(e.target.value)}
                  className="h-10 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomTuning}
                  className="ff-btn-cta ff-btn-cta-accent ff-tone-accent inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-sm font-bold"
                >
                  <Plus className="h-4 w-4" /> 保存预设
                </button>
              </div>

              {customTunings.length > 0 && (
                <div className="mt-3.5 space-y-2">
                  {customTunings.map((ct) => (
                    <div
                      key={ct.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2 text-sm"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        <strong className="text-[var(--text-primary)]">{ct.name}</strong>
                        <span className="ml-2 font-mono text-[13px] text-[var(--text-muted)]">
                          {getTuningSummary(ct)}
                        </span>
                      </span>
                      <HoldToDeleteButton
                        size="compact"
                        holdMs={1000}
                        label="删除"
                        deletedLabel="已删除"
                        ariaLabel={`删除自定义调弦「${ct.name}」，按住 1.0 秒确认`}
                        onConfirm={() => {
                          removeCustomTuning(ct.id);
                          setBackupMessage(`已删除自定义调弦「${ct.name}」。`);
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* 本地数据备份与恢复 */}
      <section
        data-tour="analytics-backup"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-sm sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--text-primary)]">本地数据备份与重置</h3>
          <CardCollapseButton collapsed={backupCard.collapsed} onToggle={backupCard.toggle} />
        </div>
        {!backupCard.collapsed && (
        <>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-[var(--text-secondary)]">
            全部训练进度与自定义调弦保存在浏览器本地 IndexedDB，支持离线与 JSON 迁移
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Download className="h-4 w-4" /> 导出 JSON 备份
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ff-btn-tactile ff-tone-neutral inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Upload className="h-4 w-4" /> 导入恢复
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleImportFile(e.target.files?.[0])}
            />
            <HoldToDeleteButton
              size="default"
              holdMs={1500}
              label="按住清空记录"
              deletedLabel="已清空"
              ariaLabel="清空全部训练记录，按住 1.5 秒确认"
              messages={{
                holding: '正在按住清空训练记录，松开即可取消',
                cancelled: '已取消清空训练记录',
                deleted: '已清空全部训练记录',
              }}
              deleted={resetDone}
              onConfirm={handleConfirmReset}
            />
          </div>
        </div>
        {backupMessage && (
          <div
            className="mt-3 rounded-xl border px-4 py-2 text-sm font-medium"
            style={{
              backgroundColor: 'var(--tone-cyan-bg)',
              borderColor: 'var(--tone-cyan-border)',
              color: 'var(--tone-cyan-text)',
            }}
          >
            {backupMessage}
          </div>
        )}
        </>
        )}
      </section>

      <RotatedFretboardModal
        open={rotatedOpen}
        onClose={() => setRotatedOpen(false)}
        title="全指板薄弱热力图"
        subtitle={heatMode === 'accuracy' ? '正确率视图' : '反应耗时视图'}
      >
        {(sv) => (
          <FretboardSVG
            tuning={tuning}
            fretCount={settings.fretCount}
            leftHanded={settings.leftHanded}
            woodTheme={settings.woodTheme}
            heatmapCells={heatOverlay}
            largeDisplay={settings.fontScale === 'large'}
            stageViewport={sv}
            onCellClick={handleCellClick}
          />
        )}
      </RotatedFretboardModal>
    </div>
  );
}
