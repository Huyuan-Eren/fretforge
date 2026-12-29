import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Layers, Info } from 'lucide-react';
import { FretboardSVG, type FretboardMarker } from '../components/fretboard/FretboardSVG';
import { RotatedFretboardModal } from '../components/fretboard/RotatedFretboardModal';
import { CardCollapseButton, useCardCollapsed } from '../components/ui/CollapsibleCard';
import { NavIndicatorGroup } from '../components/ui/NavIndicatorGroup';
import { applyMobileOrientation } from '../core/ui/orientation';
import type { MobileOrientationMode } from '../core/training/types';
import { DiatonicChordStrip } from '../components/theory/DiatonicChordStrip';
import { ConceptBadge, TheoryGuideCard } from '../components/theory/TheoryGuideCard';
import {
  degreeToJianpu,
  formatMidiNoteName,
  getRootSpecById,
  makePositionKey,
  midiToFreq,
  mod12,
  spellChordNotes,
  spellScaleNotes,
} from '../core/music/notes';
import { getIntervalInfo } from '../core/music/intervals';
import { getScaleById, getScaleDegreeLabel, getScalePositions } from '../core/music/scales';
import { filterVoicingsForWindow, generateChordVoicings, getChordById } from '../core/music/chords';
import { getDiatonicChords, getProgressionPresets } from '../core/music/diatonic';
import {
  getChordsForTier,
  getRootsForTier,
  getScalesForTier,
  getSystemModesForTier,
  isTierUnlocked,
} from '../core/music/proficiency';
import { generate3NPSPatterns, generateCagedPositions } from '../core/music/systems';
import { FRETBOARD_LEGEND_ITEMS, type FretboardLegendItem } from '../core/music/theoryGuide';
import type { CagedShapeName, DiatonicChordMode, FretPosition } from '../core/music/types';
import {
  playArpeggio,
  playChordStrum,
  playPluckedNote,
  stopAllScheduledAudio,
} from '../core/audio/karplusStrong';
import { useAppStore, type ExploreLabelMode } from '../store/useAppStore';

function LegendSwatch({ id }: { id: FretboardLegendItem['id'] }) {
  if (id === 'root') return <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-[var(--note-root)]" />;
  if (id === 'third') return <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-[var(--note-third)]" />;
  if (id === 'fifth') return <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-[var(--note-fifth)]" />;
  if (id === 'seventh') return <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-[var(--note-seventh)]" />;
  if (id === 'extension') return <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-[var(--note-extension)]" />;
  if (id === 'characteristic') {
    return <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[var(--note-char-ring)] bg-transparent" />;
  }
  return (
    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[#25221e]">
      <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white" />
    </span>
  );
}

function LegendItemWithTooltip({
  item,
  alignRight,
}: {
  item: FretboardLegendItem;
  alignRight: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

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
    <span
      ref={wrapRef}
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
        className="ff-btn-icon inline-flex cursor-help items-center gap-1.5 rounded-md border-b border-dashed border-[var(--border-strong)] px-1 py-0.5 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <LegendSwatch id={item.id} />
        <span>{item.label}</span>
      </button>

      {open && (
        <div
          role="tooltip"
          className={`fixed inset-x-3 bottom-20 z-50 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 text-left shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-full sm:mb-2.5 sm:w-72 sm:max-w-[calc(100vw-2rem)] ${
            alignRight ? 'sm:right-0' : 'sm:left-0'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <LegendSwatch id={item.id} />
            <span>{item.shortTitle}</span>
          </div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            {item.detail}
          </p>
          <p className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--accent-text)' }}>
            {item.example}
          </p>
        </div>
      )}
    </span>
  );
}

export function ExploreView() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setOrientationHint = useAppStore((s) => s.setOrientationHint);
  const explore = useAppStore((s) => s.explore);
  const updateExplore = useAppStore((s) => s.updateExplore);
  const getCurrentTuning = useAppStore((s) => s.getCurrentTuning);

  const tuning = getCurrentTuning();
  const tier = settings.proficiencyLevel;
  const { collapsed: filtersCollapsed, toggle: toggleFilters } = useCardCollapsed(
    'explore-filters',
    typeof window !== 'undefined' && window.innerWidth < 640,
    true,
  );
  const [rotatedOpen, setRotatedOpen] = useState(false);

  const handleChangeOrientation = useCallback(
    async (mode: MobileOrientationMode) => {
      updateSettings({ mobileOrientation: mode });
      const res = await applyMobileOrientation(mode);
      setOrientationHint(res.notice ?? null);
    },
    [setOrientationHint, updateSettings],
  );
  const availableRoots = useMemo(() => getRootsForTier(tier), [tier]);
  const availableScales = useMemo(() => getScalesForTier(tier), [tier]);
  const availableChords = useMemo(() => getChordsForTier(tier), [tier]);
  const availableSystemModes = useMemo(() => getSystemModesForTier(tier), [tier]);

  const rootSpec = useMemo(() => getRootSpecById(explore.rootId), [explore.rootId]);
  const scaleDef = useMemo(() => getScaleById(explore.scaleId), [explore.scaleId]);
  const scaleSpelling = useMemo(() => spellScaleNotes(rootSpec, scaleDef), [rootSpec, scaleDef]);

  const cagedPatterns = useMemo(
    () => generateCagedPositions(tuning, rootSpec.pitchClass, scaleDef, settings.fretCount),
    [tuning, rootSpec.pitchClass, scaleDef, settings.fretCount],
  );

  const npsResult = useMemo(
    () => generate3NPSPatterns(tuning, rootSpec.pitchClass, scaleDef, settings.fretCount),
    [tuning, rootSpec.pitchClass, scaleDef, settings.fretCount],
  );

  const activeSystemInfo = useMemo(() => {
    if (explore.systemMode === 'caged' && explore.selectedCagedShape !== 'ALL') {
      const pat =
        cagedPatterns.find((p) => p.shape === explore.selectedCagedShape) ?? cagedPatterns[0];
      if (pat) {
        return {
          window: [pat.minFret, pat.maxFret] as [number, number],
          label: `${pat.shape}型把位`,
          shape: pat.shape as CagedShapeName,
        };
      }
    } else if (explore.systemMode === '3nps') {
      const pat =
        npsResult.patterns[Math.min(explore.selectedNpsIndex - 1, npsResult.patterns.length - 1)] ??
        npsResult.patterns[0];
      if (pat) {
        return {
          window: [pat.minFret, pat.maxFret] as [number, number],
          label: pat.label,
          shape: undefined,
        };
      }
    }
    return { window: null, label: null, shape: undefined };
  }, [
    explore.systemMode,
    explore.selectedCagedShape,
    explore.selectedNpsIndex,
    cagedPatterns,
    npsResult.patterns,
  ]);

  const diatonicContext = useMemo(
    () => getDiatonicChords(rootSpec, scaleDef, explore.diatonicChordMode),
    [rootSpec, scaleDef, explore.diatonicChordMode],
  );
  const progressionPresets = useMemo(
    () => getProgressionPresets(diatonicContext.sourceScale.id),
    [diatonicContext.sourceScale.id],
  );
  const availableProgressionPresets = useMemo(() => {
    const unlocked = progressionPresets.filter((p) => isTierUnlocked(p.minTier, tier));
    return unlocked.length > 0 ? unlocked : progressionPresets;
  }, [progressionPresets, tier]);

  const isDiatonicMode = explore.overlayChordEnabled && explore.selectedDiatonicDegree !== null;
  const activeDiatonicEntry =
    isDiatonicMode && explore.selectedDiatonicDegree !== null
      ? diatonicContext.chords[explore.selectedDiatonicDegree] ?? null
      : null;

  const activeChordRootSpec = activeDiatonicEntry ? activeDiatonicEntry.rootSpec : rootSpec;
  const chordDef = useMemo(
    () => (activeDiatonicEntry ? activeDiatonicEntry.chordDef : getChordById(explore.overlayChordId)),
    [activeDiatonicEntry, explore.overlayChordId],
  );
  const chordSpelling = useMemo(
    () => spellChordNotes(activeChordRootSpec, chordDef),
    [activeChordRootSpec, chordDef],
  );
  const isTonicOverlay = !activeDiatonicEntry || activeDiatonicEntry.degreeIndex === 0;

  const allChordVoicings = useMemo(
    () =>
      explore.overlayChordEnabled
        ? generateChordVoicings(tuning, activeChordRootSpec.pitchClass, chordDef, settings.fretCount, {
            includeOpenShapes: true,
            includeCagedShapes: explore.systemMode === 'caged',
            onlyRootPosition: tier === 'beginner',
          })
        : [],
    [
      explore.overlayChordEnabled,
      explore.systemMode,
      tuning,
      activeChordRootSpec.pitchClass,
      chordDef,
      settings.fretCount,
      tier,
    ],
  );
  const { voicings: chordVoicings } = useMemo(
    () =>
      filterVoicingsForWindow(
        allChordVoicings,
        activeSystemInfo.window,
        isTonicOverlay ? activeSystemInfo.shape : undefined,
      ),
    [allChordVoicings, activeSystemInfo.window, activeSystemInfo.shape, isTonicOverlay],
  );

  const safeVoicingIndex = Math.min(explore.overlayVoicingIndex, Math.max(0, chordVoicings.length - 1));
  const activeVoicing = chordVoicings[safeVoicingIndex] ?? null;

  const [lastClicked, setLastClicked] = useState<FretPosition | null>(null);
  const [guideMode, setGuideMode] = useState<'chord' | 'scale'>(
    explore.overlayChordEnabled ? 'chord' : 'scale',
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    availableProgressionPresets[0]?.id ?? '',
  );
  const [beatsPerChord, setBeatsPerChord] = useState<2 | 4>(2);
  const [isPlayingProgression, setIsPlayingProgression] = useState(false);
  const [activeProgressionStep, setActiveProgressionStep] = useState(0);
  const progressionTimerRef = useRef<number | null>(null);

  const stopProgression = useCallback(() => {
    if (progressionTimerRef.current !== null) {
      window.clearTimeout(progressionTimerRef.current);
      progressionTimerRef.current = null;
    }
    setIsPlayingProgression(false);
    setActiveProgressionStep(0);
    stopAllScheduledAudio();
  }, []);

  useEffect(() => {
    if (!availableProgressionPresets.some((p) => p.id === selectedPresetId)) {
      setSelectedPresetId(availableProgressionPresets[0]?.id ?? '');
    }
  }, [availableProgressionPresets, selectedPresetId]);

  useEffect(() => {
    stopProgression();
  }, [explore.scaleId, stopProgression]);

  useEffect(() => {
    return () => {
      if (progressionTimerRef.current !== null) {
        window.clearTimeout(progressionTimerRef.current);
        progressionTimerRef.current = null;
      }
      stopAllScheduledAudio();
    };
  }, []);

  const activePreset = useMemo(
    () =>
      availableProgressionPresets.find((p) => p.id === selectedPresetId) ??
      availableProgressionPresets[0] ??
      null,
    [availableProgressionPresets, selectedPresetId],
  );

  const resolveVoicingMidisForDegree = useCallback(
    (degreeIdx: number): number[] => {
      const entry = diatonicContext.chords[degreeIdx];
      if (!entry) return [];
      const all = generateChordVoicings(
        tuning,
        entry.rootSpec.pitchClass,
        entry.chordDef,
        settings.fretCount,
        {
          includeOpenShapes: true,
          includeCagedShapes: explore.systemMode === 'caged',
          onlyRootPosition: tier === 'beginner',
        },
      );
      const { voicings } = filterVoicingsForWindow(
        all,
        activeSystemInfo.window,
        degreeIdx === 0 ? activeSystemInfo.shape : undefined,
      );
      const v = voicings[0];
      if (v) {
        return v.positions.map((p) => p.midi);
      }
      const base = 48 + entry.rootSpec.pitchClass;
      return entry.chordDef.intervals.map((iv) => base + iv);
    },
    [diatonicContext.chords, tuning, settings.fretCount, explore.systemMode, tier, activeSystemInfo],
  );

  const playbackRef = useRef({
    bpm: settings.bpm,
    beatsPerChord,
    preset: activePreset,
    resolveVoicingMidisForDegree,
    updateExplore,
  });
  playbackRef.current = {
    bpm: settings.bpm,
    beatsPerChord,
    preset: activePreset,
    resolveVoicingMidisForDegree,
    updateExplore,
  };

  useEffect(() => {
    if (!isPlayingProgression) return;
    let cancelled = false;

    const runStep = (stepIdx: number) => {
      if (cancelled) return;
      const { bpm, beatsPerChord: beats, preset, resolveVoicingMidisForDegree: getMidis, updateExplore: patchExplore } =
        playbackRef.current;
      if (!preset || preset.degrees.length === 0) {
        setIsPlayingProgression(false);
        return;
      }
      const safeStep = stepIdx % preset.degrees.length;
      const degreeIdx = preset.degrees[safeStep];
      setActiveProgressionStep(safeStep);
      patchExplore({
        overlayChordEnabled: true,
        selectedDiatonicDegree: degreeIdx,
        overlayVoicingIndex: 0,
      });
      const midis = getMidis(degreeIdx);
      if (midis.length > 0) {
        playChordStrum(midis, 24);
      }

      const beatMs = 60000 / Math.max(40, Math.min(220, bpm));
      const intervalMs = Math.max(400, Math.round(beatMs * beats));
      progressionTimerRef.current = window.setTimeout(() => {
        runStep((safeStep + 1) % preset.degrees.length);
      }, intervalMs);
    };

    runStep(0);

    return () => {
      cancelled = true;
      if (progressionTimerRef.current !== null) {
        window.clearTimeout(progressionTimerRef.current);
        progressionTimerRef.current = null;
      }
    };
  }, [isPlayingProgression]);

  useEffect(() => {
    setGuideMode(explore.overlayChordEnabled ? 'chord' : 'scale');
  }, [explore.overlayChordEnabled]);

  const chordActive = explore.overlayChordEnabled && activeVoicing !== null;

  const { markers, highlightRange, focusRange } = useMemo(() => {
    const allScalePositions = getScalePositions(tuning, rootSpec.pitchClass, scaleDef, settings.fretCount);
    let activeKeys = new Set<string>(allScalePositions.map((p) => makePositionKey(p.stringIndex, p.fret)));
    let skeletonKeys = new Set<string>();
    let hRange: [number, number] | null = null;
    let fRange: [number, number] | null = null;

    if (explore.systemMode === 'caged') {
      if (explore.selectedCagedShape === 'ALL') {
        for (const pat of cagedPatterns) {
          for (const sk of pat.chordSkeletonKeys) skeletonKeys.add(sk);
        }
      } else {
        const pat = cagedPatterns.find((p) => p.shape === explore.selectedCagedShape) ?? cagedPatterns[0];
        if (pat) {
          activeKeys = new Set(pat.positions.map((p) => makePositionKey(p.stringIndex, p.fret)));
          skeletonKeys = new Set(pat.chordSkeletonKeys);
          hRange = [pat.minFret, pat.maxFret];
          fRange = [pat.minFret, pat.maxFret];
        }
      }
    } else if (explore.systemMode === '3nps') {
      const pat =
        npsResult.patterns[Math.min(explore.selectedNpsIndex - 1, npsResult.patterns.length - 1)] ??
        npsResult.patterns[0];
      if (pat) {
        activeKeys = new Set(pat.positions.map((p) => makePositionKey(p.stringIndex, p.fret)));
        hRange = [pat.minFret, pat.maxFret];
        fRange = [pat.minFret, pat.maxFret];
      }
    }

    const chordOverlaySet = new Set<string>(
      chordActive && activeVoicing
        ? activeVoicing.positions.map((p) => makePositionKey(p.stringIndex, p.fret))
        : [],
    );
    const mutedOpenSet = new Set<number>(
      chordActive && activeVoicing?.mutedStrings ? activeVoicing.mutedStrings : [],
    );

    const charSet = new Set<number>(scaleDef.characteristicIntervals);
    const outMarkers: FretboardMarker[] = [];

    for (const pos of allScalePositions) {
      // 和弦叠加时，静音弦的 0 品不绘制音阶圆点，避免遮挡红色 ×
      if (chordActive && pos.fret === 0 && mutedOpenSet.has(pos.stringIndex)) {
        continue;
      }

      const key = makePositionKey(pos.stringIndex, pos.fret);
      const inActiveBox = activeKeys.has(key);
      const inChord = chordOverlaySet.has(key);

      if ((!inActiveBox && explore.systemMode !== 'full' && !inChord) || (chordActive && !inChord)) {
        const keepBoxColor = chordActive && explore.systemMode !== 'full' && inActiveBox;
        const dimmedSemi = mod12(pos.pitchClass - rootSpec.pitchClass);
        const dimmedInfo = getIntervalInfo(dimmedSemi);
        outMarkers.push({
          stringIndex: pos.stringIndex,
          fret: pos.fret,
          label: scaleSpelling.get(pos.pitchClass) ?? '',
          fillColor: keepBoxColor ? dimmedInfo.colorVar : chordActive ? '#4a443e' : '#3f3a34',
          dimmed: true,
          sizeScale: keepBoxColor ? 0.84 : 0.76,
        });
        continue;
      }

      const semi = inChord
        ? mod12(pos.pitchClass - activeChordRootSpec.pitchClass)
        : mod12(pos.pitchClass - rootSpec.pitchClass);
      const info = getIntervalInfo(semi);
      const noteName = inChord
        ? (chordSpelling.get(pos.pitchClass) ??
          formatMidiNoteName(pos.midi, activeChordRootSpec.preferFlat).replace(/\d+$/, ''))
        : (scaleSpelling.get(pos.pitchClass) ??
          formatMidiNoteName(pos.midi, rootSpec.preferFlat).replace(/\d+$/, ''));
      const chordIvIdx = inChord ? chordDef.intervals.indexOf(semi) : -1;
      const degLabel = inChord
        ? (chordIvIdx >= 0 ? chordDef.degreeLabels[chordIvIdx] : info.short)
        : getScaleDegreeLabel(scaleDef, semi) || info.short;
      const jianpuLabel = degreeToJianpu(degLabel);

      let label = noteName;
      let subLabel: string | undefined;
      if (explore.labelMode === 'degree') {
        label = degLabel;
      } else if (explore.labelMode === 'jianpu') {
        label = jianpuLabel;
      } else if (explore.labelMode === 'note-jianpu') {
        label = noteName;
        subLabel = jianpuLabel;
      } else if (explore.labelMode === 'both') {
        label = noteName;
        subLabel = degLabel;
      }

      outMarkers.push({
        stringIndex: pos.stringIndex,
        fret: pos.fret,
        label,
        subLabel,
        fillColor: info.colorVar,
        ringColor: !chordActive && skeletonKeys.has(key) ? '#38bdf8' : undefined,
        isChordTone: inChord,
        isCharacteristic: !chordActive && charSet.has(semi) && semi !== 0,
        sizeScale: inChord ? 1.15 : semi === 0 ? 1.06 : 1,
      });
    }

    if (chordActive && activeVoicing) {
      for (const vp of activeVoicing.positions) {
        const key = makePositionKey(vp.stringIndex, vp.fret);
        if (outMarkers.some((m) => makePositionKey(m.stringIndex, m.fret) === key && !m.dimmed)) {
          continue;
        }
        const semi = mod12(vp.pitchClass - activeChordRootSpec.pitchClass);
        const info = getIntervalInfo(semi);
        const name =
          chordSpelling.get(vp.pitchClass) ??
          formatMidiNoteName(vp.midi, activeChordRootSpec.preferFlat).replace(/\d+$/, '');
        const chordIvIdx = chordDef.intervals.indexOf(semi);
        const degLabel = chordIvIdx >= 0 ? chordDef.degreeLabels[chordIvIdx] : info.short;
        const jp = degreeToJianpu(degLabel);
        outMarkers.push({
          stringIndex: vp.stringIndex,
          fret: vp.fret,
          label:
            explore.labelMode === 'degree'
              ? degLabel
              : explore.labelMode === 'jianpu'
                ? jp
                : name,
          subLabel:
            explore.labelMode === 'both'
              ? degLabel
              : explore.labelMode === 'note-jianpu'
                ? jp
                : undefined,
          fillColor: info.colorVar,
          isChordTone: true,
          sizeScale: 1.15,
        });
      }
      if (explore.systemMode === 'full') {
        hRange = [activeVoicing.minFret, activeVoicing.maxFret];
      }
      fRange = [activeVoicing.minFret, activeVoicing.maxFret];
    }

    return { markers: outMarkers, highlightRange: hRange, focusRange: fRange };
  }, [
    tuning,
    rootSpec,
    activeChordRootSpec,
    chordDef,
    scaleDef,
    settings.fretCount,
    explore,
    cagedPatterns,
    npsResult,
    chordActive,
    activeVoicing,
    scaleSpelling,
    chordSpelling,
  ]);

  const handleFretClick = (pos: FretPosition) => {
    setLastClicked(pos);
    void playPluckedNote(pos.midi);
  };

  const handlePlayScale = () => {
    const startMidi = tuning.stringsMidi[5] + (((rootSpec.pitchClass - tuning.stringsMidi[5]) % 12) + 12) % 12;
    const midis = [...scaleDef.intervals, 12].map((iv) => startMidi + iv);
    playArpeggio(midis, 190);
  };

  const handlePlayChord = (strum: boolean) => {
    if (activeVoicing) {
      const midis = activeVoicing.positions.map((p) => p.midi);
      if (strum) playChordStrum(midis);
      else playArpeggio([...midis].sort((a, b) => a - b), 150);
    } else {
      const base = 48 + activeChordRootSpec.pitchClass;
      const midis = chordDef.intervals.map((iv) => base + iv);
      if (strum) playChordStrum(midis);
      else playArpeggio(midis, 150);
    }
  };

  const handleSelectDiatonicDegree = (degreeIndex: number) => {
    stopProgression();
    if (explore.overlayChordEnabled && explore.selectedDiatonicDegree === degreeIndex) {
      updateExplore({ overlayChordEnabled: false, selectedDiatonicDegree: null, overlayVoicingIndex: 0 });
      return;
    }
    updateExplore({
      overlayChordEnabled: true,
      selectedDiatonicDegree: degreeIndex,
      overlayVoicingIndex: 0,
    });
    const midis = resolveVoicingMidisForDegree(degreeIndex);
    if (midis.length > 0) {
      playChordStrum(midis, 26);
    }
  };

  const handleChangeDiatonicChordMode = (mode: DiatonicChordMode) => {
    updateExplore({ diatonicChordMode: mode, overlayVoicingIndex: 0 });
  };

  const handleToggleProgression = () => {
    if (isPlayingProgression) {
      stopProgression();
      return;
    }
    if (!activePreset || activePreset.degrees.length === 0) return;
    setIsPlayingProgression(true);
  };

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* 1. 精简核心控制区（全尺寸支持收起，收起后保留单行摘要胶囊） */}
      <section
        data-tour="explore-filters"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-sm sm:p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleFilters}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-left"
          >
            <span className="truncate text-sm font-extrabold text-[var(--text-primary)]">
              {rootSpec.label} {scaleDef.name}
            </span>
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
              {explore.systemMode === 'full'
                ? '全指板'
                : explore.systemMode === 'caged'
                  ? 'CAGED'
                  : '3NPS'}
            </span>
            {explore.overlayChordEnabled && (
              <span
                className="rounded-md border px-1.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--tone-emerald-bg)',
                  borderColor: 'var(--tone-emerald-border)',
                  color: 'var(--tone-emerald-text)',
                }}
              >
                + {activeDiatonicEntry ? activeDiatonicEntry.chordLabel : `${activeChordRootSpec.label}${chordDef.symbol}`}
              </span>
            )}
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {filtersCollapsed && (
              <button
                type="button"
                onClick={handlePlayScale}
                aria-label="试听音阶"
                className="ff-btn-tactile ff-tone-accent inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} />
                <span className="hidden sm:inline">试听</span>
              </button>
            )}
            <CardCollapseButton
              collapsed={filtersCollapsed}
              onToggle={toggleFilters}
              labelCollapsed="展开筛选"
              labelExpanded="收起筛选"
            />
          </div>
        </div>

        {/* 折叠态下保留 CAGED/3NPS 一键切把位条 */}
        {filtersCollapsed && explore.systemMode === 'caged' && (
          <div className="no-scrollbar mt-2 overflow-x-auto pb-1.5">
            <NavIndicatorGroup<CagedShapeName | 'ALL'>
              ariaLabel="CAGED 把位快速切换"
              value={explore.selectedCagedShape}
              onChange={(shape) =>
                updateExplore({
                  selectedCagedShape: shape,
                  overlayVoicingIndex: 0,
                })
              }
              swipeable={false}
              className="inline-flex items-center gap-1"
              items={(['ALL', 'C', 'A', 'G', 'E', 'D'] as const).map((shape) => ({
                id: shape,
                content: shape === 'ALL' ? '全部' : `${shape}型`,
              }))}
              itemClassName={(isActive) =>
                `shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)]'
                    : 'bg-[var(--bg-inset)] text-[var(--text-muted)]'
                }`
              }
            />
          </div>
        )}

        {filtersCollapsed && explore.systemMode === '3nps' && (
          <div className="no-scrollbar mt-2 overflow-x-auto pb-1.5">
            <NavIndicatorGroup<string>
              ariaLabel="3NPS 把位快速切换"
              value={String(explore.selectedNpsIndex)}
              onChange={(id) =>
                updateExplore({
                  selectedNpsIndex: Number(id),
                  overlayVoicingIndex: 0,
                })
              }
              swipeable={false}
              measureKey={`${explore.scaleId}:${npsResult.patterns.length}`}
              className="inline-flex items-center gap-1"
              items={npsResult.patterns.map((pat, idx) => ({
                id: String(idx + 1),
                content:
                  npsResult.fallbackMode === '3nps'
                    ? `P${idx + 1} (${pat.minFret}-${pat.maxFret})`
                    : `${pat.label}`,
              }))}
              itemClassName={(isActive) =>
                `shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)]'
                    : 'bg-[var(--bg-inset)] text-[var(--text-muted)]'
                }`
              }
            />
          </div>
        )}

        {!filtersCollapsed && (
        <div className="mt-3">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12">
          {/* 调性根音 */}
          <div className="lg:col-span-2">
            <label className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-[var(--text-secondary)]">
              <span>调性 / 根音</span>
              <ConceptBadge conceptKey="enharmonic" />
            </label>
            <select
              aria-label="选择调性根音"
              value={explore.rootId}
              onChange={(e) => updateExplore({ rootId: e.target.value, overlayVoicingIndex: 0 })}
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
            >
              {availableRoots.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} {tier === 'beginner' ? '调' : `(${r.preferFlat ? '降号调' : '升号调'})`}
                </option>
              ))}
            </select>
          </div>

          {/* 音阶 */}
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text-secondary)]">
              {tier === 'beginner' ? '常用音阶' : tier === 'intermediate' ? '音阶 / 布鲁斯' : '音阶 / 教会调式'}
            </label>
            <select
              aria-label="选择音阶或调式"
              value={explore.scaleId}
              onChange={(e) =>
                updateExplore({ scaleId: e.target.value as typeof explore.scaleId, selectedNpsIndex: 1 })
              }
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
            >
              {availableScales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* 指型体系 */}
          <div className="lg:col-span-3">
            <label className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-[var(--text-secondary)]">
              <span>指型体系</span>
              {tier !== 'beginner' && <ConceptBadge conceptKey="caged" />}
              {tier === 'advanced' && <ConceptBadge conceptKey="3nps" />}
            </label>
            <NavIndicatorGroup<typeof explore.systemMode>
              ariaLabel="指型体系"
              value={explore.systemMode}
              onChange={(id) =>
                updateExplore({
                  systemMode: id,
                  overlayVoicingIndex: 0,
                })
              }
              measureKey={tier}
              className="flex h-10 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
              items={(
                [
                  { id: 'full', label: '全指板' },
                  { id: 'caged', label: 'CAGED' },
                  { id: '3nps', label: '3NPS' },
                ] as const
              )
                .filter((m) => availableSystemModes.includes(m.id))
                .map((m) => ({
                  id: m.id,
                  content: m.label,
                }))}
              itemClassName={(isActive) =>
                `flex-1 rounded-lg text-sm font-bold transition ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`
              }
            />
          </div>

          {/* 标记显示 */}
          <div className="lg:col-span-4">
            <label className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-[var(--text-secondary)]">
              <span>标记显示</span>
              <ConceptBadge conceptKey="root-degree" />
            </label>
            <NavIndicatorGroup<ExploreLabelMode>
              ariaLabel="标记显示"
              value={explore.labelMode}
              onChange={(id) => updateExplore({ labelMode: id })}
              measureKey={tier}
              className="flex min-h-10 flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
              items={(tier === 'beginner'
                ? ([
                    { id: 'note', label: '音名' },
                    { id: 'jianpu', label: '简谱' },
                    { id: 'note-jianpu', label: '音名+简谱' },
                  ] as const)
                : ([
                    { id: 'note', label: '音名' },
                    { id: 'jianpu', label: '简谱' },
                    { id: 'degree', label: '度数' },
                    { id: 'note-jianpu', label: '音+简' },
                    { id: 'both', label: '音+度' },
                  ] as const)
              ).map((m) => ({
                id: m.id as ExploreLabelMode,
                content: m.label,
              }))}
              itemClassName={(isActive) =>
                `flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-bold transition ${
                  isActive
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`
              }
            />
          </div>
        </div>

        {/* 二级紧凑工具栏：把位切换 / 和弦叠加 / 试听 */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {explore.systemMode === 'caged' && (
              <NavIndicatorGroup<CagedShapeName | 'ALL'>
                ariaLabel="CAGED 把位切换"
                value={explore.selectedCagedShape}
                onChange={(shape) =>
                  updateExplore({
                    selectedCagedShape: shape,
                    overlayVoicingIndex: 0,
                  })
                }
                className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
                items={(['ALL', 'C', 'A', 'G', 'E', 'D'] as const).map((shape) => ({
                  id: shape,
                  content: shape === 'ALL' ? '全部' : `${shape}型`,
                }))}
                itemClassName={(isActive) =>
                  `rounded-lg px-2.5 py-1 text-[13px] font-bold transition ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`
                }
              />
            )}

            {explore.systemMode === '3nps' && (
              <NavIndicatorGroup<string>
                ariaLabel="3NPS 把位切换"
                value={String(explore.selectedNpsIndex)}
                onChange={(id) =>
                  updateExplore({
                    selectedNpsIndex: Number(id),
                    overlayVoicingIndex: 0,
                  })
                }
                measureKey={`${explore.scaleId}:${npsResult.patterns.length}`}
                className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1"
                items={npsResult.patterns.map((pat, idx) => ({
                  id: String(idx + 1),
                  content:
                    npsResult.fallbackMode === '3nps'
                      ? `P${idx + 1} (${pat.minFret}-${pat.maxFret})`
                      : `${pat.label}`,
                }))}
                itemClassName={(isActive) =>
                  `rounded-lg px-2.5 py-1 text-[13px] font-semibold tabular-nums transition ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-border)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`
                }
              />
            )}

            {/* 和弦骨架叠加 */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1.5">
              <button
                type="button"
                onClick={() => {
                  if (explore.overlayChordEnabled) stopProgression();
                  updateExplore({ overlayChordEnabled: !explore.overlayChordEnabled });
                }}
                className={`ff-btn-tactile inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-bold ${
                  explore.overlayChordEnabled ? 'ff-tone-emerald' : 'ff-tone-neutral'
                }`}
                style={
                  explore.overlayChordEnabled
                    ? {
                        backgroundColor: 'var(--tone-emerald-bg)',
                        color: 'var(--tone-emerald-text)',
                        border: '1px solid var(--tone-emerald-border)',
                      }
                    : {
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <Layers className="h-4 w-4" />
                和弦叠加
              </button>
              {explore.overlayChordEnabled && (
                <>
                  {activeDiatonicEntry ? (
                    <div className="flex items-center gap-1.5">
                      <span
                        className="rounded-lg border px-2.5 py-1 font-mono text-[13px] font-bold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent-border)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        调内 {activeDiatonicEntry.roman} · {activeDiatonicEntry.chordLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          stopProgression();
                          updateExplore({ selectedDiatonicDegree: null, overlayVoicingIndex: 0 });
                        }}
                        className="ff-btn-tactile ff-tone-neutral rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[12px] font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                      >
                        切回自由和弦
                      </button>
                    </div>
                  ) : (
                    <select
                      aria-label="选择叠加和弦"
                      value={explore.overlayChordId}
                      onChange={(e) => {
                        stopProgression();
                        updateExplore({
                          selectedDiatonicDegree: null,
                          overlayChordId: e.target.value as typeof explore.overlayChordId,
                          overlayVoicingIndex: 0,
                        });
                      }}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[13px] font-semibold text-[var(--text-primary)] outline-none"
                    >
                      {availableChords.map((c) => (
                        <option key={c.id} value={c.id}>
                          {rootSpec.label}
                          {c.symbol} ({c.name})
                        </option>
                      ))}
                    </select>
                  )}
                  {chordVoicings.length > 0 && (
                    <select
                      aria-label="选择和弦转位与把位"
                      value={safeVoicingIndex}
                      onChange={(e) => updateExplore({ overlayVoicingIndex: Number(e.target.value) })}
                      className="max-w-[230px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[13px] text-[var(--text-primary)] outline-none"
                    >
                      {chordVoicings.slice(0, 24).map((v, idx) => (
                        <option key={v.id} value={idx}>
                          {v.stringGroupLabel} · {v.inversionLabel} ({v.minFret}-{v.maxFret}品)
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePlayScale}
              className="ff-btn-tactile ff-tone-accent inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
            >
              <Volume2 className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
              试听音阶
            </button>
            {explore.overlayChordEnabled && (
              <>
                <button
                  type="button"
                  onClick={() => handlePlayChord(false)}
                  className="ff-btn-tactile ff-tone-emerald rounded-xl border px-3 py-1.5 text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--tone-emerald-bg)',
                    borderColor: 'var(--tone-emerald-border)',
                    color: 'var(--tone-emerald-text)',
                  }}
                >
                  分解
                </button>
                <button
                  type="button"
                  onClick={() => handlePlayChord(true)}
                  className="ff-btn-tactile ff-tone-emerald rounded-xl border px-3 py-1.5 text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--tone-emerald-bg)',
                    borderColor: 'var(--tone-emerald-border)',
                    color: 'var(--tone-emerald-text)',
                  }}
                >
                  扫弦
                </button>
              </>
            )}
          </div>
        </div>

        {/* 3NPS 对五声音阶降级提示 */}
        {explore.systemMode === '3nps' && npsResult.notice && (
          <div
            className="mt-3 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[13px] leading-relaxed"
            style={{
              backgroundColor: 'var(--tone-amber-bg)',
              borderColor: 'var(--tone-amber-border)',
              color: 'var(--tone-amber-text)',
            }}
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{npsResult.notice}</span>
          </div>
        )}
        </div>
        )}
      </section>

      {/* 2. 主指板（绝对 C 位） */}
      <div className="space-y-2.5" data-tour="explore-fretboard">
        <FretboardSVG
          tuning={tuning}
          fretCount={settings.fretCount}
          leftHanded={settings.leftHanded}
          woodTheme={settings.woodTheme}
          markers={markers}
          highlightRange={highlightRange}
          focusRange={focusRange}
          mutedStrings={explore.overlayChordEnabled ? activeVoicing?.mutedStrings : undefined}
          largeDisplay={settings.fontScale === 'large'}
          orientationMode={settings.mobileOrientation}
          showOrientationControls
          onChangeOrientationMode={(mode) => void handleChangeOrientation(mode)}
          onOpenRotatedOverlay={() => setRotatedOpen(true)}
          onCellClick={handleFretClick}
        />

        {/* 指板底部信息条：可悬停解释图例 + 点击音高反馈 */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {FRETBOARD_LEGEND_ITEMS.map((item, idx) => (
              <LegendItemWithTooltip
                key={item.id}
                item={item}
                alignRight={idx >= FRETBOARD_LEGEND_ITEMS.length - 2}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chordActive && activeVoicing && (
              <span
                className="rounded-lg border px-2.5 py-1 text-[13px] font-semibold"
                style={{
                  backgroundColor: 'var(--tone-emerald-bg)',
                  borderColor: 'var(--tone-emerald-border)',
                  color: 'var(--tone-emerald-text)',
                }}
              >
                {activeDiatonicEntry
                  ? `调内聚焦：${rootSpec.label}调 ${activeDiatonicEntry.roman} · ${activeDiatonicEntry.chordLabel}（${activeVoicing.inversionLabel} · 圆点按 ${activeDiatonicEntry.chordLabel} 音程着色`
                  : `和弦聚焦：${activeChordRootSpec.label}${chordDef.symbol}（${activeVoicing.inversionLabel}`}
                {activeSystemInfo.label
                  ? ` · ${activeVoicing.minFret}-${activeVoicing.maxFret}品 · 已随 ${activeSystemInfo.label} 联动`
                  : activeDiatonicEntry
                    ? ''
                    : ' · 已淡化非和弦音'}
                ）
              </span>
            )}
            {lastClicked && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {lastClicked.stringIndex + 1}弦{lastClicked.fret}品 ·{' '}
                <span style={{ color: 'var(--accent-text)' }}>
                  {formatMidiNoteName(lastClicked.midi, rootSpec.preferFlat)}
                </span>{' '}
                · {midiToFreq(lastClicked.midi).toFixed(1)}Hz
              </div>
            )}
          </div>
        </div>

        {/* 开放和弦按法提示 */}
        {explore.overlayChordEnabled && activeVoicing?.fingerHint && (
          <div
            className="flex flex-wrap items-center gap-2 rounded-xl border px-4 py-2.5 text-sm"
            style={{
              backgroundColor: 'var(--tone-emerald-bg)',
              borderColor: 'var(--tone-emerald-border)',
              color: 'var(--tone-emerald-text)',
            }}
          >
            <span className="font-bold">开放指法提示：</span>
            <span>{activeVoicing.fingerHint}</span>
            {activeVoicing.mutedStrings && activeVoicing.mutedStrings.length > 0 && (
              <span style={{ color: 'var(--tone-rose-text)' }}>
                （左端标 × 的{' '}
                {[...activeVoicing.mutedStrings]
                  .sort((a, b) => b - a)
                  .map((s) => `${s + 1}`)
                  .join('/')}
                {' '}弦不弹）
              </span>
            )}
          </div>
        )}
      </div>

      {/* 3. 调内顺阶和弦级数带与进行轮播（紧贴主指板下方，不挤压首屏） */}
      <DiatonicChordStrip
        context={diatonicContext}
        tier={tier}
        activeDegree={isDiatonicMode ? explore.selectedDiatonicDegree : null}
        chordMode={explore.diatonicChordMode}
        presets={progressionPresets}
        selectedPresetId={activePreset?.id ?? ''}
        isPlayingProgression={isPlayingProgression}
        activeProgressionStep={activeProgressionStep}
        beatsPerChord={beatsPerChord}
        bpm={settings.bpm}
        onSelectDegree={handleSelectDiatonicDegree}
        onChangeChordMode={handleChangeDiatonicChordMode}
        onSelectPreset={(id) => {
          setSelectedPresetId(id);
          setActiveProgressionStep(0);
        }}
        onChangeBeatsPerChord={setBeatsPerChord}
        onTogglePlayProgression={handleToggleProgression}
      />

      {/* 4. 下方双栏乐理速解与同根音听觉对比区 */}
      <TheoryGuideCard
        mode={explore.overlayChordEnabled ? guideMode : 'scale'}
        rootSpec={rootSpec}
        chordRootSpec={activeChordRootSpec}
        diatonicContext={
          activeDiatonicEntry
            ? {
                keyLabel: rootSpec.label,
                scaleName: diatonicContext.sourceScale.name,
                entry: activeDiatonicEntry,
              }
            : undefined
        }
        chordId={chordDef.id}
        scaleId={explore.scaleId}
        proficiencyLevel={tier}
        showModeToggle={explore.overlayChordEnabled}
        onModeChange={setGuideMode}
        onSelectChord={(cid) => {
          stopProgression();
          updateExplore({
            overlayChordEnabled: true,
            selectedDiatonicDegree: null,
            overlayChordId: cid,
            overlayVoicingIndex: 0,
          });
        }}
        onSelectScale={(sid) => updateExplore({ scaleId: sid, selectedNpsIndex: 1 })}
      />

      <RotatedFretboardModal
        open={rotatedOpen}
        onClose={() => setRotatedOpen(false)}
        title={`${rootSpec.label} ${scaleDef.name}${
          chordActive
            ? ` · ${activeDiatonicEntry ? activeDiatonicEntry.chordLabel : `${activeChordRootSpec.label}${chordDef.symbol}`}`
            : ''
        }`}
        subtitle={activeSystemInfo.label || undefined}
        headerActions={
          <>
            <button
              type="button"
              onClick={handlePlayScale}
              className="ff-btn-tactile ff-tone-accent inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
            >
              <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} />
              <span>音阶</span>
            </button>
            {explore.overlayChordEnabled && (
              <button
                type="button"
                onClick={() => handlePlayChord(true)}
                className="ff-btn-tactile ff-tone-emerald rounded-lg border px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--tone-emerald-bg)',
                  borderColor: 'var(--tone-emerald-border)',
                  color: 'var(--tone-emerald-text)',
                }}
              >
                扫弦
              </button>
            )}
          </>
        }
      >
        {(sv) => (
          <FretboardSVG
            tuning={tuning}
            fretCount={settings.fretCount}
            leftHanded={settings.leftHanded}
            woodTheme={settings.woodTheme}
            markers={markers}
            highlightRange={highlightRange}
            focusRange={focusRange}
            mutedStrings={explore.overlayChordEnabled ? activeVoicing?.mutedStrings : undefined}
            largeDisplay={settings.fontScale === 'large'}
            stageViewport={sv}
            onCellClick={handleFretClick}
          />
        )}
      </RotatedFretboardModal>
    </div>
  );
}
