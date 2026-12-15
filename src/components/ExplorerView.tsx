import React, { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { BUNDLED_DATASETS } from '../data/manifest';
import type {
  BundledDatasetId,
  ColormapName,
  MasterProjectionMode,
  PipelineOutput,
  PipelineParams,
  ViewportLayerMode,
} from '../pipeline/types';
import { CafmCanvas } from './CafmCanvas';
import { SpectraChart } from './SpectraChart';

interface ExplorerViewProps {
  output: PipelineOutput;
  params: PipelineParams;
  onUpdateParams: (patch: Partial<PipelineParams>) => void;
  onResetParams: () => void;
  biasIndex: number;
  onChangeBiasIndex: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  layerMode: ViewportLayerMode;
  onChangeLayerMode: (mode: ViewportLayerMode) => void;
  colormap: ColormapName;
  onChangeColormap: (c: ColormapName) => void;
  showAnnuli: boolean;
  onToggleAnnuli: () => void;
  probeMode: boolean;
  onToggleProbeMode: () => void;
  selectedDefectId: string | null;
  onSelectDefect: (id: string) => void;
  onAddManualProbe: (xNm: number, yNm: number) => void;
  onRemoveManualProbe: (id: string) => void;
  onUploadFiles: (files: FileList) => void;
  onOpenIbwStudio: () => void;
  datasetLabel: string;
  activeSource: 'ibw' | 'png';
  activeBundledId: BundledDatasetId;
  onSelectBundledDataset: (id: BundledDatasetId) => void;
  isLoadingPng: boolean;
}

const BASE_LAYER_TABS: Array<{ id: ViewportLayerMode; label: string }> = [
  { id: 'aligned', label: 'Aligned Stack' },
  { id: 'raw1', label: 'Raw Scan 1' },
  { id: 'raw2', label: 'Raw Scan 2' },
  { id: 'master', label: 'Master Map' },
];

const MASTER_MODES: Array<{ id: MasterProjectionMode; label: string }> = [
  { id: 'std', label: 'Std. Dev' },
  { id: 'range', label: 'Max-Min' },
  { id: 'pca', label: 'PCA PC1' },
  { id: 'dog', label: 'DoG' },
];

export function ExplorerView({
  output,
  params,
  onUpdateParams,
  onResetParams,
  biasIndex,
  onChangeBiasIndex,
  isPlaying,
  onTogglePlay,
  layerMode,
  onChangeLayerMode,
  colormap,
  onChangeColormap,
  showAnnuli,
  onToggleAnnuli,
  probeMode,
  onToggleProbeMode,
  selectedDefectId,
  onSelectDefect,
  onAddManualProbe,
  onRemoveManualProbe,
  onUploadFiles,
  onOpenIbwStudio,
  datasetLabel,
  activeSource,
  activeBundledId,
  onSelectBundledDataset,
  isLoadingPng,
}: ExplorerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeFrame = output.frames[biasIndex] ?? output.frames[0];
  const activeDefect =
    output.defects.find((d) => d.id === selectedDefectId) ?? output.defects[0] ?? null;

  const layerTabs: Array<{ id: ViewportLayerMode; label: string }> = output.hasTopography
    ? [...BASE_LAYER_TABS, { id: 'topography', label: 'Topography (nm)' }]
    : BASE_LAYER_TABS;

  const effectiveLayer: ViewportLayerMode =
    layerMode === 'topography' && !activeFrame.topoAlignedNm ? 'aligned' : layerMode;

  const topoDisplay = React.useMemo(() => {
    if (!activeFrame.topoAlignedNm) return null;
    const src = activeFrame.topoAlignedNm;
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = 0; i < src.length; i++) {
      if (src[i] < mn) mn = src[i];
      if (src[i] > mx) mx = src[i];
    }
    const span = Math.max(mx - mn, 1e-6);
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = (src[i] - mn) / span;
    return out;
  }, [activeFrame.topoAlignedNm]);

  const canvasData =
    effectiveLayer === 'aligned'
      ? activeFrame.aligned
      : effectiveLayer === 'raw1'
        ? activeFrame.raw1
        : effectiveLayer === 'raw2'
          ? activeFrame.raw2
          : effectiveLayer === 'topography' && topoDisplay
            ? topoDisplay
            : output.masterMaps[params.masterProjection];

  const biasSign = activeFrame.biasV >= 0 ? '+' : '';
  const canvasTitle =
    effectiveLayer === 'master'
      ? `Global Master Projection (${MASTER_MODES.find((m) => m.id === params.masterProjection)?.label})`
      : `${layerTabs.find((t) => t.id === effectiveLayer)?.label} · V_bias = ${biasSign}${activeFrame.biasV.toFixed(2)} V`;

  const canvasSubtitle =
    effectiveLayer === 'master'
      ? `Collapsed across ${output.biasCount} biases · PCA PC1 explains ${(output.masterMaps.pcaExplainedVarianceRatio * 100).toFixed(1)}% variance`
      : `Drift Δx ${activeFrame.drift.cumDxNm >= 0 ? '+' : ''}${activeFrame.drift.cumDxNm.toFixed(2)} nm · Δy ${activeFrame.drift.cumDyNm >= 0 ? '+' : ''}${activeFrame.drift.cumDyNm.toFixed(2)} nm · ${
          activeFrame.drift.registrationSource === 'topography'
            ? '● Topo-locked'
            : activeFrame.drift.interpolated
              ? '▲ Interpolated gap'
              : `● Conf ${activeFrame.drift.interConfidence.toFixed(2)}`
        }${activeFrame.isSaturated ? ' · ▲ ±20 nA rail' : ''}`;

  const handleSelectBiasByVoltage = (v: number) => {
    const idx = output.frames.findIndex((f) => Math.abs(f.biasV - v) < 1e-4);
    if (idx >= 0) onChangeBiasIndex(idx);
  };

  const activeSpecPoint = activeDefect?.spectrum[biasIndex];
  const unitLabel = output.currentUnit === 'nA' ? 'nA' : 'norm';
  const isHighMag = output.fovNm <= 20;
  const r1Min = isHighMag ? 0.4 : 2.5;
  const r1Max = isHighMag ? 2.8 : 7.5;
  const r3Min = isHighMag ? 2.6 : 11.0;
  const r3Max = isHighMag ? 5.2 : 22.0;
  const sliderStep = isHighMag ? 0.1 : 0.5;

  const firstBiasV = output.frames[0]?.biasV ?? 2.0;
  const midBiasV = output.frames[Math.floor(output.frames.length / 2)]?.biasV ?? 0.0;
  const lastBiasV = output.frames[output.frames.length - 1]?.biasV ?? -2.0;
  const fmtV = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2)} V`;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
      {/* Compact top summary strip */}
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-950">
            Bias-Dependent MoS₂ cAFM Defect Explorer
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            {datasetLabel} · {output.frameCount} scans · {output.biasCount} biases · {output.fovNm.toFixed(0)} nm FOV · {output.sweepOrder === 'ascending' ? 'Reverse sweep' : 'Forward sweep'} · {output.defects.length} tracked · Units: {unitLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-slate-200/75 rounded-md">
            {BUNDLED_DATASETS.map((ds) => {
              const isAct = activeSource === 'png' && activeBundledId === ds.id;
              return (
                <button
                  key={ds.id}
                  type="button"
                  disabled={isLoadingPng}
                  onClick={() => onSelectBundledDataset(ds.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap disabled:opacity-50 ${
                    isAct
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ds.shortLabel}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onOpenIbwStudio}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Upload .ibw
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Upload PNG
          </button>
          <button
            type="button"
            onClick={onResetParams}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Asymmetric Split Console: Left Controls (310px) + Main Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 pt-5 items-start">
        {/* Left Control Column */}
        <aside className="bg-white border border-slate-200 divide-y divide-slate-200">
          {/* Bias Sweep Scrubber */}
          <section className="p-4">
            <div className="flex items-baseline justify-between mb-2">
              <label htmlFor="bias-scrubber" className="text-xs font-semibold text-slate-800">
                Sample Bias Voltage
              </label>
              <span className="text-lg font-mono font-semibold tabular-nums text-blue-600">
                {biasSign}{activeFrame.biasV.toFixed(2)} <span className="text-xs text-slate-400 font-normal">V</span>
              </span>
            </div>

            <input
              id="bias-scrubber"
              type="range"
              min={0}
              max={output.frames.length - 1}
              step={1}
              value={biasIndex}
              onChange={(e) => onChangeBiasIndex(Number(e.target.value))}
              className="w-full accent-blue-600"
            />

            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 mt-1 mb-3">
              <span>{fmtV(firstBiasV)}</span>
              <span>{fmtV(midBiasV)}</span>
              <span>{fmtV(lastBiasV)}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeBiasIndex(Math.max(0, biasIndex - 1))}
                disabled={biasIndex === 0}
                aria-label="Previous bias frame"
                className="p-2 text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause Sweep' : 'Play Sweep'}
              </button>
              <button
                type="button"
                onClick={() => onChangeBiasIndex(Math.min(output.frames.length - 1, biasIndex + 1))}
                disabled={biasIndex === output.frames.length - 1}
                aria-label="Next bias frame"
                className="p-2 text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* Module 1 & Display Controls */}
          <section className="p-4 space-y-3">
            <h2 className="text-xs font-semibold text-slate-800">
              1. Scan Conditioning & Display
            </h2>

            <label className="flex items-center justify-between gap-2 text-xs text-slate-700">
              <span>Horizontal Line Destriping</span>
              <input
                type="checkbox"
                checked={params.destripe}
                onChange={(e) => onUpdateParams({ destripe: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <label htmlFor="colormap-select" className="text-xs text-slate-700">
                Colormap
              </label>
              <select
                id="colormap-select"
                value={colormap}
                onChange={(e) => onChangeColormap(e.target.value as ColormapName)}
                className="text-xs font-mono bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800"
              >
                <option value="hot">Hot (cAFM)</option>
                <option value="inferno">Inferno</option>
                <option value="viridis">Viridis</option>
                <option value="grayscale">Grayscale</option>
              </select>
            </div>
          </section>

          {/* Module 2 Controls */}
          <section className="p-4 space-y-3">
            <h2 className="text-xs font-semibold text-slate-800">
              2. Master Map & Detection
            </h2>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
              {MASTER_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateParams({ masterProjection: m.id })}
                  className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    params.masterProjection === m.id
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="dog-threshold" className="text-slate-600">
                  DoG Sensitivity
                </label>
                <span className="font-mono tabular-nums text-slate-800">
                  {params.detectionThresholdSigma.toFixed(1)} σ
                </span>
              </div>
              <input
                id="dog-threshold"
                type="range"
                min={1.8}
                max={4.5}
                step={0.1}
                value={params.detectionThresholdSigma}
                onChange={(e) => onUpdateParams({ detectionThresholdSigma: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
          </section>

          {/* Module 3 Controls */}
          <section className="p-4 space-y-3">
            <h2 className="text-xs font-semibold text-slate-800">
              3. Concentric Annulus & CNR
            </h2>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="r1-slider" className="text-slate-600">Core Aperture r₁</label>
                <span className="font-mono tabular-nums text-slate-800">{params.r1CoreNm.toFixed(1)} nm</span>
              </div>
              <input
                id="r1-slider"
                type="range"
                min={r1Min}
                max={r1Max}
                step={sliderStep}
                value={params.r1CoreNm}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onUpdateParams({
                    r1CoreNm: v,
                    r2InnerNm: Math.max(params.r2InnerNm, Number((v + sliderStep * 3).toFixed(1))),
                  });
                }}
                className="w-full accent-blue-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="r3-slider" className="text-slate-600">Background Outer r₃</label>
                <span className="font-mono tabular-nums text-slate-800">{params.r3OuterNm.toFixed(1)} nm</span>
              </div>
              <input
                id="r3-slider"
                type="range"
                min={r3Min}
                max={r3Max}
                step={sliderStep}
                value={params.r3OuterNm}
                onChange={(e) => onUpdateParams({ r3OuterNm: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="cnr-slider" className="text-slate-600">CNR Reliability Cutoff</label>
                <span className="font-mono tabular-nums text-slate-800">{params.cnrThreshold.toFixed(1)}</span>
              </div>
              <input
                id="cnr-slider"
                type="range"
                min={1.0}
                max={4.0}
                step={0.2}
                value={params.cnrThreshold}
                onChange={(e) => onUpdateParams({ cnrThreshold: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
          </section>
        </aside>

        {/* Main Stage: Spatial Viewport + Synchronized Defect Readout & Live I-V */}
        <div className="space-y-6 min-w-0">
          {/* Viewport Mode Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
              {layerTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeLayerMode(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    effectiveLayer === tab.id
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleAnnuli}
                className={`px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  showAnnuli
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {showAnnuli ? 'Hide Annuli' : 'Show Annuli'}
              </button>
              <button
                type="button"
                onClick={onToggleProbeMode}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  probeMode
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                {probeMode ? 'Cancel Probe' : 'Add Probe'}
              </button>
            </div>
          </div>

          {/* 2-Column Main Inspection Split: Canvas (Left) + Live Spectra & Tracked Sites (Right) */}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(360px,470px)_1fr] gap-6 items-start">
            <div className="bg-white border border-slate-200 p-4">
              <CafmCanvas
                data={canvasData}
                size={output.size}
                fovNm={output.fovNm}
                colormap={colormap}
                biasIndex={biasIndex}
                title={canvasTitle}
                subtitle={canvasSubtitle}
                defects={output.defects}
                selectedDefectId={activeDefect?.id ?? null}
                onSelectDefect={onSelectDefect}
                showAnnuli={showAnnuli}
                r1CoreNm={params.r1CoreNm}
                r2InnerNm={params.r2InnerNm}
                r3OuterNm={params.r3OuterNm}
                probeMode={probeMode}
                onAddManualProbe={onAddManualProbe}
              />
            </div>

            {/* Right Column: Live Synchronized Local I-V + CNR + Defect Table */}
            <div className="space-y-5 min-w-0">
              {activeDefect ? (
                <>
                  {/* Active Defect Numeric Strip */}
                  <div className="bg-white border border-slate-200 p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          {activeDefect.label} · {activeDefect.clusterLabel}
                        </h2>
                        <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                          Master ({activeDefect.masterXNm.toFixed(1)}, {activeDefect.masterYNm.toFixed(1)}) nm · FWHM r ≈ {activeDefect.estimatedRadiusNm.toFixed(1)} nm
                          {activeDefect.contrastInversion ? ' · Contrast polarity inversion detected' : ''}
                        </p>
                      </div>
                      {activeSpecPoint && (
                        <span
                          className={`text-xs font-mono font-medium ${
                            activeSpecPoint.reliable ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {activeSpecPoint.reliable
                            ? `● Tracked (CNR ${activeSpecPoint.cnr.toFixed(2)})`
                            : `▲ Low Confidence (CNR ${activeSpecPoint.cnr.toFixed(2)})`}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-4 pt-3">
                      <div>
                        <div className="text-[11px] text-slate-500">Reliable Biases</div>
                        <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                          {activeDefect.reliableCount}
                          <span className="text-xs font-normal text-slate-400"> / {output.biasCount}</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Peak CNR</div>
                        <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                          {activeDefect.maxCnr.toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">I_diff at Active V ({unitLabel})</div>
                        <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                          {activeSpecPoint
                            ? `${activeSpecPoint.iDiff >= 0 ? '+' : ''}${activeSpecPoint.iDiff.toFixed(3)}`
                            : '—'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Synchronized Local I-V Chart */}
                  <div className="bg-white border border-slate-200 p-4">
                    <SpectraChart
                      defects={output.defects}
                      activeDefectId={activeDefect.id}
                      quantity="idiff"
                      activeBiasV={activeFrame.biasV}
                      cnrThreshold={params.cnrThreshold}
                      onSelectBiasV={handleSelectBiasByVoltage}
                      height={215}
                      title={`Background-Subtracted Local I-V · I_diff(V) = I_defect − I_bg (${unitLabel})`}
                      yAxisLabel={`I_diff (${unitLabel})`}
                    />
                  </div>
                </>
              ) : (
                <div className="bg-white border border-slate-200 p-6 text-sm text-slate-600">
                  No defects exceeded the current DoG threshold ({params.detectionThresholdSigma.toFixed(1)} σ). Lower DoG Sensitivity or click Add Probe to sample a site.
                </div>
              )}

              {/* Detected Defects & Custom Probes Table */}
              <div className="bg-white border border-slate-200">
                <div className="px-4 py-2.5 border-b border-slate-200 flex items-baseline justify-between">
                  <h2 className="text-xs font-semibold text-slate-800">
                    Tracked Defect Catalog
                  </h2>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    Click row to inspect annulus & spectrum
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                        <th className="py-2 px-3">ID</th>
                        <th className="py-2 px-3">Master (x, y)</th>
                        <th className="py-2 px-3">Reliable V</th>
                        <th className="py-2 px-3">Peak CNR</th>
                        <th className="py-2 px-3">Flags</th>
                        <th className="py-2 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {output.defects.map((d) => {
                        const isSel = d.id === activeDefect?.id;
                        return (
                          <tr
                            key={d.id}
                            className={`transition-colors ${
                              isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2 px-3 font-semibold">
                              <button
                                type="button"
                                onClick={() => onSelectDefect(d.id)}
                                className="inline-flex items-center gap-2 text-slate-900 hover:text-blue-600"
                              >
                                <span
                                  className="w-2.5 h-2.5 inline-block rounded-xs shrink-0"
                                  style={{ backgroundColor: d.color }}
                                />
                                {d.id}
                              </button>
                            </td>
                            <td className="py-2 px-3 text-slate-700">
                              {d.masterXNm.toFixed(1)}, {d.masterYNm.toFixed(1)} nm
                            </td>
                            <td className="py-2 px-3 text-slate-700">
                              {d.reliableCount}/{output.biasCount}
                            </td>
                            <td className="py-2 px-3 text-slate-700">{d.maxCnr.toFixed(2)}</td>
                            <td className="py-2 px-3 font-sans text-slate-600">
                              {d.overlappingNeighborIds.length > 0 ? (
                                <span className="text-amber-700 font-medium">
                                  ▲ Overlap ({d.overlappingNeighborIds.join(', ')})
                                </span>
                              ) : d.contrastInversion ? (
                                <span className="text-blue-700">In-gap inversion</span>
                              ) : (
                                <span className="text-slate-500">Isolated</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-sans">
                              {d.isManualProbe ? (
                                <button
                                  type="button"
                                  onClick={() => onRemoveManualProbe(d.id)}
                                  aria-label={`Remove ${d.label}`}
                                  className="text-slate-400 hover:text-rose-600 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onSelectDefect(d.id)}
                                  className="text-blue-600 hover:underline text-xs font-medium"
                                >
                                  {isSel ? 'Selected' : 'Inspect'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
