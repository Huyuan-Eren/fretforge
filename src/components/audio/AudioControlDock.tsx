import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Play,
  Square,
  Minus,
  Plus,
  Settings2,
  Headphones,
  X,
} from 'lucide-react';
import { supportsAudioOutputSelection } from '../../core/audio/audioContext';
import type { AudioDeviceSnapshot } from '../../core/audio/audioDevices';
import { MetronomeEngine, type TimeSignatureBeats } from '../../core/audio/metronome';
import type { MicPitchMonitor } from '../../core/audio/micInput';
import { formatMidiNoteName } from '../../core/music/notes';
import { useAppStore } from '../../store/useAppStore';

interface AudioControlDockProps {
  micMonitor: MicPitchMonitor;
  audioSnapshot: AudioDeviceSnapshot;
  onMicToggle: () => Promise<void>;
  onSelectInputDevice: (deviceId: string) => Promise<void>;
  onSelectOutputDevice: (sinkId: string) => Promise<void>;
  onPromptStartMic: (deviceId?: string) => Promise<void>;
  onDismissNotice: () => void;
}

export function AudioControlDock({
  micMonitor,
  audioSnapshot,
  onMicToggle,
  onSelectInputDevice,
  onSelectOutputDevice,
  onPromptStartMic,
  onDismissNotice,
}: AudioControlDockProps) {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const liveMic = useAppStore((s) => s.liveMic);
  const metronomeRunning = useAppStore((s) => s.metronomeRunning);
  const metronomeBeat = useAppStore((s) => s.metronomeBeat);
  const lastMetronomeAccent = useAppStore((s) => s.lastMetronomeAccent);
  const setMetronomeState = useAppStore((s) => s.setMetronomeState);

  const [micMenuOpen, setMicMenuOpen] = useState(false);
  const micMenuRef = useRef<HTMLDivElement | null>(null);
  const metronomeRef = useRef<MetronomeEngine | null>(null);
  const canSelectOutput = supportsAudioOutputSelection();

  useEffect(() => {
    const engine = new MetronomeEngine({
      bpm: settings.bpm,
      beatsPerBar: settings.beatsPerBar,
      onBeat: (beatIndex, isAccent) => {
        setMetronomeState(true, beatIndex, isAccent);
      },
    });
    metronomeRef.current = engine;
    return () => {
      engine.stop();
    };
    // 仅在挂载时初始化单例节拍器
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    metronomeRef.current?.setBpm(settings.bpm);
  }, [settings.bpm]);

  useEffect(() => {
    metronomeRef.current?.setBeatsPerBar(settings.beatsPerBar);
  }, [settings.beatsPerBar]);

  useEffect(() => {
    micMonitor.setNoiseGate(settings.noiseGate);
  }, [settings.noiseGate, micMonitor]);

  useEffect(() => {
    const notice = liveMic.notice;
    if (!notice) return;
    const ttl = notice.actionLabel ? 12000 : 6000;
    const id = window.setTimeout(() => {
      onDismissNotice();
    }, ttl);
    return () => window.clearTimeout(id);
  }, [liveMic.notice, onDismissNotice]);

  useEffect(() => {
    if (!micMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (micMenuRef.current && !micMenuRef.current.contains(e.target as Node)) {
        setMicMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMicMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [micMenuOpen]);

  const toggleMetronome = async () => {
    const engine = metronomeRef.current;
    if (!engine) return;
    if (metronomeRunning) {
      engine.stop();
      setMetronomeState(false, -1, false);
    } else {
      await engine.start();
      setMetronomeState(true, 0, true);
    }
  };

  const frame = liveMic.lastFrame;
  const noteName = frame?.detected ? formatMidiNoteName(frame.midi, false) : '--';
  const cents = frame?.detected ? Math.round(frame.cents) : 0;
  const meterPercent = frame ? Math.min(100, Math.round((frame.rms / 0.16) * 100)) : 0;
  const gatePercent = Math.min(100, Math.round((settings.noiseGate / 0.16) * 100));
  const clampedCentsOffset = Math.max(-50, Math.min(50, cents));
  const isInTune = frame?.detected && Math.abs(cents) <= 12;

  const notice = liveMic.notice;
  const noticeStyle =
    notice?.tone === 'success'
      ? {
          backgroundColor: 'var(--tone-emerald-bg)',
          borderColor: 'var(--tone-emerald-border)',
          color: 'var(--tone-emerald-text)',
        }
      : notice?.tone === 'warning'
        ? {
            backgroundColor: 'var(--tone-amber-bg)',
            borderColor: 'var(--tone-amber-border)',
            color: 'var(--tone-amber-text)',
          }
        : {
            backgroundColor: 'var(--tone-cyan-bg)',
            borderColor: 'var(--tone-cyan-border)',
            color: 'var(--tone-cyan-text)',
          };

  return (
    <footer
      className="sticky bottom-0 z-20 border-t border-[var(--border-subtle)] backdrop-blur-md"
      style={{ backgroundColor: 'var(--bg-header)' }}
    >
      {notice && (
        <div
          className="border-b px-4 py-2 text-sm font-medium"
          style={noticeStyle}
          role="status"
          aria-live="polite"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2.5">
            <Headphones className="h-4 w-4 shrink-0" />
            <span className="text-center">{notice.message}</span>
            {notice.actionLabel && (
              <button
                type="button"
                onClick={() => void onPromptStartMic(notice.actionDeviceId)}
                className="rounded-lg border px-2.5 py-0.5 text-[13px] font-bold transition hover:opacity-90"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {notice.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="关闭提示"
              className="rounded-md p-0.5 opacity-80 transition hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* 左侧：持琴收音、设置弹层与大字调音表 */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void onMicToggle()}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition"
            style={
              liveMic.active
                ? {
                    backgroundColor: 'var(--tone-emerald-bg)',
                    borderColor: 'var(--tone-emerald-border)',
                    color: 'var(--tone-emerald-text)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }
            }
          >
            {liveMic.active ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            <span>{liveMic.active ? '收音中' : '持琴收音'}</span>
          </button>

          {/* 音频设备向上弹出层 */}
          <div className="relative" ref={micMenuRef}>
            <button
              type="button"
              onClick={() => setMicMenuOpen((v) => !v)}
              aria-expanded={micMenuOpen}
              aria-label="音频输入输出设备设置"
              title={liveMic.activeDeviceLabel || '音频输入输出设备设置'}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-sm font-semibold transition ${
                micMenuOpen
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Settings2 className="h-4 w-4" />
              <span className="hidden sm:inline">音频设备</span>
            </button>

            {micMenuOpen && (
              <div className="absolute bottom-full left-0 z-40 mb-2 w-80 space-y-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[var(--text-primary)]">音频输入与输出设备</div>
                  {liveMic.active && liveMic.activeDeviceLabel && (
                    <span
                      className="max-w-[140px] truncate rounded-md border px-1.5 py-0.5 text-[11px] font-semibold"
                      title={liveMic.activeDeviceLabel}
                      style={{
                        backgroundColor: 'var(--tone-emerald-bg)',
                        borderColor: 'var(--tone-emerald-border)',
                        color: 'var(--tone-emerald-text)',
                      }}
                    >
                      {liveMic.activeDeviceLabel}
                    </span>
                  )}
                </div>

                {/* 收音输入 */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="mic-device-select"
                    className="block text-[13px] font-semibold text-[var(--text-secondary)]"
                  >
                    收音输入（麦 / 声卡）
                  </label>
                  <select
                    id="mic-device-select"
                    aria-label="选择音频输入设备"
                    value={liveMic.selectedDeviceId}
                    onChange={(e) => void onSelectInputDevice(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                  >
                    <option value="">
                      跟随系统默认
                      {audioSnapshot.defaultInputLabel ? ` (${audioSnapshot.defaultInputLabel})` : ''}
                    </option>
                    {audioSnapshot.inputs.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 播放输出 */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="output-device-select"
                    className="block text-[13px] font-semibold text-[var(--text-secondary)]"
                  >
                    播放输出（外放 / 耳机）
                  </label>
                  {canSelectOutput ? (
                    <select
                      id="output-device-select"
                      aria-label="选择音频输出设备"
                      value={settings.preferredOutputDeviceId}
                      onChange={(e) => void onSelectOutputDevice(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                    >
                      <option value="">
                        跟随系统默认
                        {audioSnapshot.defaultOutputLabel ? ` (${audioSnapshot.defaultOutputLabel})` : ''}
                      </option>
                      {audioSnapshot.outputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[12px] text-[var(--text-muted)]">
                      当前浏览器不支持网页切换输出设备，外放/耳机由系统自动切换。
                    </div>
                  )}
                </div>

                {/* 耳机热插拔策略 */}
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-[12px] font-bold text-[var(--text-secondary)]">耳机热插拔策略</div>
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px] text-[var(--text-primary)]">
                    <span>插入新耳机麦自动切换</span>
                    <input
                      type="checkbox"
                      checked={settings.autoSwitchNewMic}
                      onChange={(e) => updateSettings({ autoSwitchNewMic: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px] text-[var(--text-primary)]">
                    <span>未开麦时插入自动开启收音</span>
                    <input
                      type="checkbox"
                      checked={settings.autoStartMicOnPlug}
                      onChange={(e) => updateSettings({ autoStartMicOnPlug: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px] text-[var(--text-primary)]">
                    <span>锁定当前收音设备</span>
                    <input
                      type="checkbox"
                      checked={settings.lockMicDevice}
                      onChange={(e) => updateSettings({ lockMicDevice: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[var(--text-secondary)]">实时电平与噪声门限</span>
                    <span className="font-mono tabular-nums text-[var(--text-muted)]">
                      {settings.noiseGate.toFixed(3)}
                    </span>
                  </div>
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)] ring-1 ring-[var(--border-subtle)]">
                    <div
                      className="h-full transition-all duration-75"
                      style={{
                        width: `${meterPercent}%`,
                        backgroundColor: meterPercent >= gatePercent ? '#10b981' : 'var(--text-muted)',
                      }}
                    />
                    <div
                      className="absolute top-0 h-full w-0.5 bg-[var(--accent-primary)]"
                      style={{ left: `${gatePercent}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="噪声门限"
                    min={0.004}
                    max={0.08}
                    step={0.002}
                    value={settings.noiseGate}
                    onChange={(e) => updateSettings({ noiseGate: Number(e.target.value) })}
                    className="h-1.5 w-full accent-[var(--accent-primary)]"
                  />
                </div>

                <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
                  USB / Type-C / 独立分孔支持热识别；3.5mm 复合口由系统底层切换麦。
                </p>
              </div>
            )}
          </div>

          {/* 迷你实时调音表 */}
          <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
            <span
              className="w-10 text-center font-mono text-base font-extrabold tabular-nums"
              style={{
                color: frame?.detected
                  ? isInTune
                    ? 'var(--tone-emerald-text)'
                    : 'var(--tone-amber-text)'
                  : 'var(--text-muted)',
              }}
            >
              {noteName}
            </span>
            <div className="relative h-2.5 w-24 overflow-hidden rounded-full bg-[var(--bg-inset)] ring-1 ring-[var(--border-subtle)]">
              <div
                className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2"
                style={{ backgroundColor: 'var(--text-muted)' }}
              />
              {frame?.detected && (
                <div
                  className="absolute top-0 h-full w-2.5 -translate-x-1/2 rounded-full transition-all duration-75"
                  style={{
                    left: `${50 + clampedCentsOffset}%`,
                    backgroundColor: isInTune ? '#10b981' : '#f59e0b',
                  }}
                />
              )}
            </div>
            <span className="w-11 text-right font-mono text-[13px] font-semibold tabular-nums text-[var(--text-secondary)]">
              {frame?.detected ? `${cents > 0 ? '+' : ''}${cents}c` : '0c'}
            </span>
          </div>
        </div>

        {/* 右侧：节拍器与主音量 */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => void toggleMetronome()}
              aria-label={metronomeRunning ? '停止节拍器' : '启动节拍器'}
              className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                metronomeRunning
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:opacity-90'
              }`}
            >
              {metronomeRunning ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
            </button>

            <span
              className="h-2.5 w-2.5 rounded-full transition-all"
              style={{
                backgroundColor: metronomeRunning
                  ? lastMetronomeAccent
                    ? '#e56b26'
                    : '#0891b2'
                  : 'var(--border-strong)',
              }}
            />

            <button
              type="button"
              onClick={() => updateSettings({ bpm: Math.max(40, settings.bpm - 5) })}
              className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              aria-label="降低BPM"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-11 text-center font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
              {settings.bpm}
            </span>
            <button
              type="button"
              onClick={() => updateSettings({ bpm: Math.min(200, settings.bpm + 5) })}
              className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              aria-label="提高BPM"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            <select
              aria-label="拍号"
              value={settings.beatsPerBar}
              onChange={(e) =>
                updateSettings({ beatsPerBar: Number(e.target.value) as TimeSignatureBeats })
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[13px] font-semibold text-[var(--text-primary)] outline-none"
            >
              <option value={4}>4/4</option>
              <option value={3}>3/4</option>
              <option value={6}>6/8</option>
            </select>

            {metronomeRunning && metronomeBeat >= 0 && (
              <span
                className="w-5 text-center font-mono text-sm font-bold tabular-nums"
                style={{ color: 'var(--accent-text)' }}
              >
                {metronomeBeat + 1}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={settings.muted ? '取消静音' : '静音'}
              onClick={() => updateSettings({ muted: !settings.muted })}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              {settings.muted ? (
                <VolumeX className="h-4.5 w-4.5 text-rose-500" />
              ) : (
                <Volume2 className="h-4.5 w-4.5" />
              )}
            </button>
            <input
              type="range"
              aria-label="主音量"
              min={0}
              max={1}
              step={0.05}
              value={settings.muted ? 0 : settings.masterVolume}
              onChange={(e) =>
                updateSettings({ masterVolume: Number(e.target.value), muted: false })
              }
              className="h-1.5 w-20 accent-[var(--accent-primary)]"
            />
          </div>
        </div>
      </div>

      {liveMic.error && (
        <div
          className="border-t px-4 py-2 text-center text-sm font-medium"
          style={{
            backgroundColor: 'var(--tone-rose-bg)',
            borderColor: 'var(--tone-rose-border)',
            color: 'var(--tone-rose-text)',
          }}
        >
          {liveMic.error}
        </div>
      )}
    </footer>
  );
}
