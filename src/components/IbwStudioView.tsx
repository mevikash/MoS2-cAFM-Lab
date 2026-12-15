import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  FileCode2,
  FolderOpen,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { BUNDLED_DATASETS } from '../data/manifest';
import {
  DEFAULT_ASYLUM_CHANNELS,
  HACKATHON_DATASET_PRESETS,
} from '../pipeline/ibwParser';
import {
  normalizeRobustToUnit,
  type IbwChannelSelection,
  type IbwIngestConfig,
  type IbwStackBundle,
} from '../pipeline/ibwRunner';
import type {
  BundledDatasetId,
  ColormapName,
  PipelineOutput,
  PipelineParams,
} from '../pipeline/types';
import { CafmCanvas } from './CafmCanvas';
import { PythonRepoView } from './PythonRepoView';

interface IbwStudioViewProps {
  ibwBundle: IbwStackBundle | null;
  activeSource: 'ibw' | 'png';
  onSwitchSource: (src: 'ibw' | 'png') => void;
  activeBundledId: BundledDatasetId;
  onSelectBundledDataset: (id: BundledDatasetId) => void;
  isLoadingPng: boolean;
  ibwConfig: IbwIngestConfig;
  onUpdateIbwConfig: (patch: Partial<IbwIngestConfig>) => void;
  onUploadIbwFiles: (files: FileList | File[]) => void;
  onResetWorkspace: () => void;
  isLoadingIbw: boolean;
  ibwProgress: { loaded: number; total: number };
  ibwError: string | null;
  output: PipelineOutput | null;
  params: PipelineParams;
  colormap: ColormapName;
  onGoToExplorer: () => void;
  pngFrameCount: number;
  pngLabel: string;
}

type StudioSubTab = 'inspector' | 'datasets' | 'python';

function formatPhysicalValue(val: number, unit: string): string {
  if (unit === 'A') {
    const abs = Math.abs(val);
    if (abs < 1e-9) return `${(val * 1e12).toFixed(1)} pA`;
    return `${(val * 1e9).toFixed(3)} nA`;
  }
  if (unit === 'm') {
    const abs = Math.abs(val);
    if (abs < 1e-9) return `${(val * 1e12).toFixed(0)} pm`;
    return `${(val * 1e9).toFixed(3)} nm`;
  }
  return `${val.toExponential(2)} ${unit}`;
}

export function IbwStudioView({
  ibwBundle,
  activeSource,
  onSwitchSource,
  activeBundledId,
  onSelectBundledDataset,
  isLoadingPng,
  ibwConfig,
  onUpdateIbwConfig,
  onUploadIbwFiles,
  onResetWorkspace,
  isLoadingIbw,
  ibwProgress,
  ibwError,
  output,
  params,
  colormap,
  onGoToExplorer,
  pngFrameCount,
  pngLabel,
}: IbwStudioViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [subTab, setSubTab] = useState<StudioSubTab>('inspector');
  const [waveIndex, setWaveIndex] = useState(0);
  const [channelIndex, setChannelIndex] = useState(6); // Default to Current (Trace)
  const [compareRetrace, setCompareRetrace] = useState(false);

  const safeWaveIdx = ibwBundle ? Math.min(waveIndex, Math.max(0, ibwBundle.waves.length - 1)) : 0;
  const activeWave = ibwBundle ? ibwBundle.waves[safeWaveIdx] : null;
  const safeChannelIdx = activeWave ? Math.min(channelIndex, activeWave.numChannels - 1) : 0;
  const activeChannelMeta = activeWave ? activeWave.channels[safeChannelIdx] : null;

  const { displayPlane, minVal, maxVal, retracePlane, retraceChannelMeta } = useMemo(() => {
    if (!activeWave) {
      return {
        displayPlane: null,
        minVal: 0,
        maxVal: 0,
        retracePlane: null,
        retraceChannelMeta: null,
      };
    }
    const raw = activeWave.channelData[safeChannelIdx];
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] < mn) mn = raw[i];
      if (raw[i] > mx) mx = raw[i];
    }

    // Find matching Retrace/Trace partner for hysteresis comparison
    const curCh = activeWave.channels[safeChannelIdx];
    const partnerIdx = activeWave.channels.findIndex(
      (c) =>
        c.index !== safeChannelIdx &&
        c.kind === curCh.kind &&
        c.direction !== curCh.direction &&
        c.direction !== 'unknown'
    );

    return {
      displayPlane: normalizeRobustToUnit(raw),
      minVal: Number.isFinite(mn) ? mn : 0,
      maxVal: Number.isFinite(mx) ? mx : 0,
      retracePlane: partnerIdx >= 0 ? normalizeRobustToUnit(activeWave.channelData[partnerIdx]) : null,
      retraceChannelMeta: partnerIdx >= 0 ? activeWave.channels[partnerIdx] : null,
    };
  }, [activeWave, safeChannelIdx]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadIbwFiles(e.dataTransfer.files);
    }
  };

  const handleReset = () => {
    setWaveIndex(0);
    setChannelIndex(6);
    setCompareRetrace(false);
    onResetWorkspace();
  };

  const channelColormap: ColormapName =
    activeChannelMeta?.kind === 'current' ? colormap : 'inferno';

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Creative Obsidian Instrument Hero Stage */}
      <section className="obsidian-stage relative overflow-hidden border border-slate-800 text-white">
        {/* Precision Hexagonal MoS2 Lattice & Contour Field SVG Backdrop */}
        <svg
          aria-hidden="true"
          viewBox="0 0 900 380"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
        >
          <defs>
            <pattern id="mos2-hex" width="52" height="45" patternUnits="userSpaceOnUse">
              <path
                d="M13 0 L39 0 L52 22.5 L39 45 L13 45 L0 22.5 Z"
                fill="none"
                stroke="#334155"
                strokeWidth="0.75"
              />
              <circle cx="13" cy="0" r="1.4" fill="#60a5fa" opacity="0.55" />
              <circle cx="39" cy="45" r="1.4" fill="#f59e0b" opacity="0.5" />
            </pattern>
          </defs>
          <rect width="900" height="380" fill="url(#mos2-hex)" />
          {/* Subtle bias-potential concentric contour ellipses */}
          <g stroke="#3b82f6" fill="none" opacity="0.28">
            <ellipse cx="210" cy="295" rx="70" ry="42" strokeWidth="1" />
            <ellipse cx="210" cy="295" rx="125" ry="74" strokeWidth="0.8" strokeDasharray="4 4" />
            <ellipse cx="210" cy="295" rx="185" ry="110" strokeWidth="0.6" />
          </g>
        </svg>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.16fr_0.84fr] gap-8 p-6 sm:p-8 items-stretch">
          {/* Left Narrative & Source Governance */}
          <div className="flex flex-col justify-between space-y-6">
            <div>
              <div className="text-xs font-mono tracking-wide text-blue-300/90">
                UC Merced ML-SPM Hackathon 3 · Asylum Research Igor Binary Wave (.ibw)
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mt-2 leading-[1.12]">
                Direct .ibw Upload &amp; Multi-Channel MoS₂ Defect Framework
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-300 mt-3 max-w-2xl leading-relaxed">
                Drop raw <span className="font-mono text-white">.ibw</span> scans from Datasets 1–4 (85 nm &amp; 10 nm, forward or reverse sweep) to parse all 8 Asylum Research channels (<span className="font-mono text-slate-200">256×256×8</span>) in native Amperes and nanometers, lock drift via ZSensor topography or polarity-invariant phase correlation, extract linear &amp; semi-log I–V / dI/dV spectra, and classify in-gap states automatically.
              </p>
            </div>

            {/* Active Dataset Switcher, Bundled Experimental Datasets & Reset */}
            <div className="space-y-3.5 pt-3 border-t border-slate-800/90">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-400">
                <span>
                  Active Pipeline Feed:{' '}
                  <strong className="text-white font-semibold">
                    {activeSource === 'ibw' && ibwBundle
                      ? `${ibwBundle.detectedPresetLabel} (${ibwBundle.waves.length} .ibw · ${ibwBundle.fovNm.toFixed(0)} nm · nA)`
                      : `${pngLabel} (${pngFrameCount} scans)`}
                  </strong>
                </span>
                {output && (
                  <span className="text-slate-300">
                    {output.defects.length} {output.defects.length === 1 ? 'defect' : 'defects'} tracked · {output.biasCount} biases · {output.fovNm.toFixed(0)} nm FOV
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onGoToExplorer}
                  disabled={!output || isLoadingPng}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Open ML Explorer
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <div className="inline-flex items-center p-1 bg-slate-900/90 border border-slate-700/80 rounded-md">
                  <button
                    type="button"
                    disabled={!ibwBundle}
                    onClick={() => onSwitchSource('ibw')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap disabled:opacity-40 ${
                      activeSource === 'ibw'
                        ? 'bg-white text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Raw .ibw Stack
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchSource('png')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      activeSource === 'png'
                        ? 'bg-white text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Reference PNG Stack
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-slate-900/80 border border-slate-700 hover:border-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>

              {/* Bundled Real Experimental UC Merced Reference Stacks (Datasets 1, 3, 4) */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-mono text-slate-400 mr-1">
                  Real Experimental Stacks:
                </span>
                {BUNDLED_DATASETS.map((ds) => {
                  const isActive = activeSource === 'png' && activeBundledId === ds.id;
                  return (
                    <button
                      key={ds.id}
                      type="button"
                      disabled={isLoadingPng}
                      onClick={() => onSelectBundledDataset(ds.id)}
                      className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors whitespace-nowrap disabled:opacity-50 ${
                        isActive
                          ? 'bg-blue-600/90 text-white border-blue-400 font-semibold'
                          : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      {ds.shortLabel} · {ds.fovNm} nm
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Direct .ibw Drop Zone (Clean, No Demo Block) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center p-6 border transition-colors ${
              isDragOver
                ? 'bg-blue-950/60 border-blue-400'
                : 'bg-slate-900/75 border-slate-700/90'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".ibw"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadIbwFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <div className="text-center space-y-3 max-w-sm">
              <div className="mx-auto w-11 h-11 flex items-center justify-center border border-slate-700 bg-slate-800/80 text-blue-400">
                <Upload className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-white">
                Drop Raw .ibw Files Here
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Select 1 file for 8-channel inspection or all 82 files from{' '}
                <span className="font-mono text-slate-200">Dataset 1–4/IBW/</span> to run drift registration, tracking, linear &amp; log I–V, dI/dV, and joint classification automatically.
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoadingIbw}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-white hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  {isLoadingIbw
                    ? `Decoding .ibw (${ibwProgress.loaded}/${ibwProgress.total})...`
                    : 'Choose .ibw Files'}
                </button>
                {ibwBundle && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 rounded-md transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear .ibw
                  </button>
                )}
              </div>

              {ibwError && (
                <p className="text-xs text-amber-300 font-mono pt-1">
                  ▲ {ibwError}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Sub-Module Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/75 rounded-md overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('inspector')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'inspector'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            8-Channel IBW Inspector
          </button>
          <button
            type="button"
            onClick={() => setSubTab('datasets')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'datasets'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Datasets 1–4 &amp; IBW Spec
          </button>
          <button
            type="button"
            onClick={() => setSubTab('python')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'python'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            Python (igor2) Repo
          </button>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-500">
          {ibwBundle
            ? `${ibwBundle.waves.length} IBW wave${ibwBundle.waves.length === 1 ? '' : 's'} decoded · ${ibwBundle.pairs.length} unique bias steps · ${ibwBundle.hasTopography ? 'Topography coupled' : 'Current only'}`
            : 'No .ibw stack loaded yet · Reference PNG dataset active in Explorer'}
        </div>
      </div>

      {/* Sub-Tab 1: 8-Channel Binary Wave Inspector & Pipeline Ingest Controls */}
      {subTab === 'inspector' && (
        <>
          {ibwBundle && activeWave && displayPlane ? (
            <div className="space-y-6">
              {/* 4-Column Binary Audit KPI Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">Wave Geometry &amp; Format</div>
                  <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                    {activeWave.rows}×{activeWave.cols}×{activeWave.numChannels}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">
                    IBW v{activeWave.version} · {activeWave.littleEndian ? 'Little-Endian' : 'Big-Endian'}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">Real-Space Scan Area</div>
                  <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                    {activeWave.scanSizeNm.toFixed(1)}×{activeWave.scanSizeNm.toFixed(1)} <span className="text-xs font-normal text-slate-400">nm²</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">
                    {(activeWave.scanSizeNm / activeWave.rows).toFixed(3)} nm/px · {ibwBundle.sweepDirection} sweep
                  </div>
                </div>

                <div className="bg-white border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">±20 nA Amplifier Rail Audit</div>
                  <div
                    className={`text-xl font-mono font-semibold tabular-nums mt-1 ${
                      ibwBundle.saturatedFiles > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {ibwBundle.saturatedFiles === 0
                      ? 'Nominal'
                      : `${ibwBundle.saturatedFiles} Clipped`}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">
                    Active peak: {formatPhysicalValue(activeWave.saturationInfo.maxCurrentA, 'A')}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 p-4">
                  <div className="text-[11px] text-slate-500">Repeat-Scan Noise (σ_repeat)</div>
                  <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                    {output && activeSource === 'ibw'
                      ? `${output.meanRepeatNoise.toFixed(3)}`
                      : '—'}{' '}
                    <span className="text-xs font-normal text-slate-400">nA</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">
                    {ibwBundle.hasTopography ? '● ZSensor/Height fallback ready' : 'Current-only lock'}
                  </div>
                </div>
              </div>

              {/* Main 2-Column Binary Inspector */}
              <div className="grid grid-cols-1 xl:grid-cols-[1.15fr_0.85fr] gap-6 items-start">
                {/* Left: Interactive 8-Channel Viewer */}
                <div className="bg-white border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Multi-Channel Binary Layer Inspector · {activeWave.filename}
                      </h2>
                      <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                        {activeChannelMeta?.canonicalName} · Min {formatPhysicalValue(minVal, activeChannelMeta?.unit ?? 'a.u.')} · Max {formatPhysicalValue(maxVal, activeChannelMeta?.unit ?? 'a.u.')}
                      </p>
                    </div>
                    {retracePlane && (
                      <button
                        type="button"
                        onClick={() => setCompareRetrace((v) => !v)}
                        className={`px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap ${
                          compareRetrace
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {compareRetrace ? 'Single View' : 'Compare Trace / Retrace'}
                      </button>
                    )}
                  </div>

                  {/* Wave file scrubber */}
                  {ibwBundle.waves.length > 1 && (
                    <div className="flex items-center gap-3">
                      <label htmlFor="ibw-wave-scrubber" className="text-xs text-slate-600 whitespace-nowrap">
                        File {safeWaveIdx + 1}/{ibwBundle.waves.length}
                      </label>
                      <input
                        id="ibw-wave-scrubber"
                        type="range"
                        min={0}
                        max={ibwBundle.waves.length - 1}
                        step={1}
                        value={safeWaveIdx}
                        onChange={(e) => setWaveIndex(Number(e.target.value))}
                        className="flex-1 accent-blue-600"
                      />
                      <span className="text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {activeWave.inferredBiasV !== null
                          ? `${activeWave.inferredBiasV >= 0 ? '+' : ''}${activeWave.inferredBiasV.toFixed(2)} V`
                          : activeWave.filename}
                      </span>
                    </div>
                  )}

                  {/* 8-Channel Layer Selector Matrix */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {activeWave.channels.map((ch) => {
                      const isSel = ch.index === safeChannelIdx;
                      return (
                        <button
                          key={ch.index}
                          type="button"
                          onClick={() => setChannelIndex(ch.index)}
                          className={`text-left px-2.5 py-2 border text-xs transition-colors ${
                            isSel
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="font-semibold truncate">{ch.canonicalName}</div>
                          <div
                            className={`text-[10px] font-mono mt-0.5 ${
                              isSel ? 'text-blue-100' : 'text-slate-500'
                            }`}
                          >
                            Layer {ch.index} · {ch.unit}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Rendered Calibrated Canvas(es) */}
                  <div
                    className={`grid gap-4 ${
                      compareRetrace && retracePlane ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 max-w-[460px] mx-auto'
                    }`}
                  >
                    <CafmCanvas
                      data={displayPlane}
                      size={activeWave.rows}
                      fovNm={activeWave.scanSizeNm}
                      colormap={channelColormap}
                      biasIndex={0}
                      title={`${activeChannelMeta?.canonicalName ?? 'Channel'} (${activeChannelMeta?.unit ?? ''})`}
                      subtitle={
                        activeWave.saturationInfo.isSaturated && activeChannelMeta?.kind === 'current'
                          ? `▲ ${(activeWave.saturationInfo.saturatedFraction * 100).toFixed(1)}% pixels at ±20 nA rail`
                          : `Native ${activeWave.rows}×${activeWave.cols} px · ${activeWave.scanSizeNm.toFixed(1)} nm FOV`
                      }
                      defects={[]}
                      selectedDefectId={null}
                      onSelectDefect={() => {}}
                      showAnnuli={false}
                      r1CoreNm={params.r1CoreNm}
                      r2InnerNm={params.r2InnerNm}
                      r3OuterNm={params.r3OuterNm}
                      probeMode={false}
                    />

                    {compareRetrace && retracePlane && retraceChannelMeta && (
                      <CafmCanvas
                        data={retracePlane}
                        size={activeWave.rows}
                        fovNm={activeWave.scanSizeNm}
                        colormap={channelColormap}
                        biasIndex={0}
                        title={`${retraceChannelMeta.canonicalName} (${retraceChannelMeta.unit})`}
                        subtitle="Opposite scan direction · Check piezo lateral hysteresis"
                        defects={[]}
                        selectedDefectId={null}
                        onSelectDefect={() => {}}
                        showAnnuli={false}
                        r1CoreNm={params.r1CoreNm}
                        r2InnerNm={params.r2InnerNm}
                        r3OuterNm={params.r3OuterNm}
                        probeMode={false}
                      />
                    )}
                  </div>
                </div>

                {/* Right: General SPM Pipeline Ingest Controls + Wave Note Metadata */}
                <div className="space-y-5 min-w-0">
                  <div className="bg-white border border-slate-200 p-5 space-y-4">
                    <div className="pb-2.5 border-b border-slate-100">
                      <h2 className="text-sm font-semibold text-slate-900">
                        ML Pipeline Ingest &amp; General SPM Sweep Config
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Applies directly to your uploaded .ibw stack across all 4 ML modules.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="ibw-channel-mode" className="text-xs text-slate-700">
                          Current Channel for ML Analysis
                        </label>
                        <select
                          id="ibw-channel-mode"
                          value={ibwConfig.channelSelection}
                          onChange={(e) =>
                            onUpdateIbwConfig({
                              channelSelection: e.target.value as IbwChannelSelection,
                            })
                          }
                          className="text-xs font-mono bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-slate-800"
                        >
                          <option value="current_trace">Current (Trace) · Layer 6</option>
                          <option value="current_retrace">Current (Retrace) · Layer 7</option>
                          <option value="current_avg">Trace + Retrace Average</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="ibw-bias-mode" className="text-xs text-slate-700">
                          Bias Voltage Schedule
                        </label>
                        <select
                          id="ibw-bias-mode"
                          value={ibwConfig.biasMode}
                          onChange={(e) =>
                            onUpdateIbwConfig({
                              biasMode: e.target.value as 'auto' | 'custom_sweep',
                            })
                          }
                          className="text-xs font-mono bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-slate-800"
                        >
                          <option value="auto">Auto (Wave Note / Dataset 1–4)</option>
                          <option value="custom_sweep">Custom Material Sweep</option>
                        </select>
                      </div>

                      {ibwConfig.biasMode === 'custom_sweep' && (
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <div>
                            <label htmlFor="custom-start-v" className="block text-[11px] text-slate-500 mb-1">
                              Start (V)
                            </label>
                            <input
                              id="custom-start-v"
                              type="number"
                              step={0.1}
                              value={ibwConfig.customStartV}
                              onChange={(e) =>
                                onUpdateIbwConfig({ customStartV: Number(e.target.value) })
                              }
                              className="w-full text-xs font-mono tabular-nums border border-slate-300 rounded px-2 py-1"
                            />
                          </div>
                          <div>
                            <label htmlFor="custom-step-v" className="block text-[11px] text-slate-500 mb-1">
                              Step (V)
                            </label>
                            <input
                              id="custom-step-v"
                              type="number"
                              step={0.05}
                              value={ibwConfig.customStepV}
                              onChange={(e) =>
                                onUpdateIbwConfig({ customStepV: Number(e.target.value) })
                              }
                              className="w-full text-xs font-mono tabular-nums border border-slate-300 rounded px-2 py-1"
                            />
                          </div>
                          <div>
                            <label htmlFor="custom-scans-v" className="block text-[11px] text-slate-500 mb-1">
                              Scans / V
                            </label>
                            <select
                              id="custom-scans-v"
                              value={ibwConfig.customScansPerBias}
                              onChange={(e) =>
                                onUpdateIbwConfig({
                                  customScansPerBias: Number(e.target.value) as 1 | 2,
                                })
                              }
                              className="w-full text-xs font-mono border border-slate-300 rounded px-2 py-1 bg-white"
                            >
                              <option value={2}>2 (Repeat Pair)</option>
                              <option value={1}>1 (Single)</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-xs font-mono text-slate-500">
                        {activeSource === 'ibw'
                          ? '● Active in all 4 ML modules'
                          : 'Click to activate IBW stack'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSwitchSource('ibw');
                          onGoToExplorer();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap"
                      >
                        Inspect ML Results
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Decoded Wave Note Acquisition Metadata */}
                  <div className="bg-white border border-slate-200">
                    <div className="px-4 py-2.5 border-b border-slate-200 flex items-baseline justify-between">
                      <h2 className="text-xs font-semibold text-slate-900">
                        Decoded Wave Note Metadata (Latin-1)
                      </h2>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        {Object.keys(activeWave.noteMap).length} keys
                      </span>
                    </div>
                    <div className="max-h-[290px] overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <tbody className="divide-y divide-slate-100 font-mono">
                          {Object.entries(activeWave.noteMap).length > 0 ? (
                            Object.entries(activeWave.noteMap)
                              .slice(0, 60)
                              .map(([k, v]) => (
                                <tr key={k} className="hover:bg-slate-50">
                                  <td className="py-1.5 px-4 text-slate-500 whitespace-nowrap">
                                    {k}
                                  </td>
                                  <td className="py-1.5 px-4 text-slate-900 break-all">
                                    {v}
                                  </td>
                                </tr>
                              ))
                          ) : (
                            <tr>
                              <td className="py-4 px-4 text-slate-500 font-sans">
                                No key-value wave note lines found in this .ibw file.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Empty IBW State: Show Asylum Research 8-Channel Binary Spec & Dataset 1-4 Quick Guide */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Asylum Research IBW 8-Channel Architecture (256 × 256 × 8)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every uploaded .ibw file is parsed in native physical SI units (meters &amp; Amperes) with label verification.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                        <th className="py-2 px-4">Layer</th>
                        <th className="py-2 px-4">Channel</th>
                        <th className="py-2 px-4">Base Unit</th>
                        <th className="py-2 px-4">Pipeline Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {DEFAULT_ASYLUM_CHANNELS.map((ch, idx) => (
                        <tr key={ch.label} className="hover:bg-slate-50">
                          <td className="py-2 px-4 font-mono tabular-nums text-slate-500">{idx}</td>
                          <td className="py-2 px-4 font-medium text-slate-900">{ch.label}</td>
                          <td className="py-2 px-4 font-mono text-slate-600">{ch.unit}</td>
                          <td className="py-2 px-4 text-slate-600">
                            {ch.kind === 'current'
                              ? 'Primary I–V / dI/dV & ±20 nA saturation audit'
                              : ch.kind === 'zsensor'
                                ? 'Drift fallback (no piezo hysteresis) & Δh morphology'
                                : ch.kind === 'height'
                                  ? 'Topography cross-check'
                                  : 'Cantilever feedback error inspection'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-slate-200">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Auto-Recognized UC Merced Hackathon 3 Datasets
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Uploading MoS2_NNNN.ibw automatically maps discrete ±0.1 V steps, 2 repeat scans/bias, and FOV scale.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {Object.values(HACKATHON_DATASET_PRESETS).map((ds) => (
                    <div key={ds.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{ds.label}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{ds.description}</div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap shrink-0">
                        {ds.fovNm}×{ds.fovNm} nm²
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Sub-Tab 2: Datasets 1-4 Reference Matrix & Physics Checklist */}
      {subTab === 'datasets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                UC Merced Hackathon 3 · Dataset Ordering &amp; Sweep Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                    <th className="py-2.5 px-4">Dataset</th>
                    <th className="py-2.5 px-4">Files</th>
                    <th className="py-2.5 px-4">Scan Area</th>
                    <th className="py-2.5 px-4">Bias Sweep</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {Object.values(HACKATHON_DATASET_PRESETS).map((ds) => {
                    const isMatched = ibwBundle?.detectedPresetId === ds.id;
                    return (
                      <tr key={ds.id} className={isMatched ? 'bg-blue-50/70' : 'hover:bg-slate-50'}>
                        <td className="py-2.5 px-4 font-sans font-semibold text-slate-900">
                          {ds.label.split(' ')[0]} {ds.label.split(' ')[1]}
                          {isMatched && (
                            <span className="ml-2 text-blue-700 font-mono text-[11px]">● Loaded</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {String(ds.fileStart).padStart(4, '0')}–{String(ds.fileEnd).padStart(4, '0')}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {ds.fovNm} × {ds.fovNm} nm²
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {ds.startBiasV > 0 ? '+2.0 → −2.0 V' : '−2.0 → +2.0 V'} ({ds.stepV > 0 ? '+' : ''}{ds.stepV} V)
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Raw IBW Quantitative Checks Automated in This Workbench
            </h2>
            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <li>
                <strong className="text-slate-900">1. Axis Order &amp; Dimension Labels:</strong> Verifies <span className="font-mono">(256, 256, 8)</span> Fortran-order wave planes against Igor axis-2 labels so transposed exports never scramble channels.
              </li>
              <li>
                <strong className="text-slate-900">2. ±20 nA Amplifier Saturation Guard:</strong> Flags every scan and spectrum point where tip-sample current hits the ±20 nA ORCA amplifier ceiling/floor so dI/dV slopes are never distorted by rail clipping.
              </li>
              <li>
                <strong className="text-slate-900">3. Repeat-Scan Noise &amp; Reproducibility:</strong> Aligns Scan 1 vs. Scan 2 at each voltage and computes empirical repeat noise <span className="font-mono">σ_repeat = RMS(S1 − S2) / √2</span> in nA.
              </li>
              <li>
                <strong className="text-slate-900">4. Topography-Assisted Drift Lock &amp; Joint Classification:</strong> Uses <span className="font-mono">ZSensor (Trace)</span> (zero piezo hysteresis) to hold drift lock inside vanishing-current bandgap biases and pairs <span className="font-mono">Δh (pm)</span> with I–V and dI/dV for unsupervised defect taxonomy.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Reproducible Python (igor2) Repository */}
      {subTab === 'python' && output && <PythonRepoView output={output} params={params} />}
    </div>
  );
}
