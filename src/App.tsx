import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BUNDLED_DATASET_MAP, type RawScanAsset } from './data/manifest';
import { runCompletePipeline } from './pipeline/dsp';
import type { ParsedIbwWave } from './pipeline/ibwParser';
import {
  assembleIbwStack,
  DEFAULT_IBW_INGEST_CONFIG,
  loadIbwFileList,
  type IbwIngestConfig,
  type IbwStackBundle,
} from './pipeline/ibwRunner';
import {
  loadAssetList,
  loadBundledDataset,
  type LoadedPngStack,
} from './pipeline/runner';
import {
  DEFAULT_PIPELINE_PARAMS,
  getParamsForFov,
  type BundledDatasetId,
  type ColormapName,
  type PipelineParams,
  type ViewportLayerMode,
  type WorkspaceTab,
} from './pipeline/types';
import { buildSpectroscopyCsv, triggerFileDownload } from './utils/export';
import { ExplorerView } from './components/ExplorerView';
import { Header } from './components/Header';
import { IbwStudioView } from './components/IbwStudioView';
import {
  LogTransferView,
  type DatasetBenchmarkSnapshot,
} from './components/LogTransferView';
import { PhysicsView } from './components/PhysicsView';
import { RegistrationView } from './components/RegistrationView';
import { SpectroscopyView } from './components/SpectroscopyView';

interface ManualProbe {
  id: string;
  label: string;
  xNm: number;
  yNm: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('ibw');
  const [activeSource, setActiveSource] = useState<'ibw' | 'png'>('png');
  const [activeBundledId, setActiveBundledId] = useState<BundledDatasetId>('dataset1');

  // Cached decoded bundled datasets for instant switching between Dataset 1, 3, and 4
  const pngCacheRef = useRef<Partial<Record<BundledDatasetId, LoadedPngStack>>>({});

  // PNG reference stack state (kept cleanly separate from raw IBW module)
  const [pngStack, setPngStack] = useState<LoadedPngStack | null>(null);
  const [isLoadingPng, setIsLoadingPng] = useState(false);
  const [pngProgress, setPngProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 82,
  });
  const [pngError, setPngError] = useState<string | null>(null);

  // Dedicated raw .ibw binary stack state
  const [rawIbwWaves, setRawIbwWaves] = useState<ParsedIbwWave[] | null>(null);
  const [ibwConfig, setIbwConfig] = useState<IbwIngestConfig>(DEFAULT_IBW_INGEST_CONFIG);
  const [isLoadingIbw, setIsLoadingIbw] = useState(false);
  const [ibwProgress, setIbwProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 0,
  });
  const [ibwError, setIbwError] = useState<string | null>(null);

  const [params, setParams] = useState<PipelineParams>(DEFAULT_PIPELINE_PARAMS);
  const [manualProbes, setManualProbes] = useState<ManualProbe[]>([]);
  const [biasIndex, setBiasIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [layerMode, setLayerMode] = useState<ViewportLayerMode>('aligned');
  const [colormap, setColormap] = useState<ColormapName>('hot');
  const [showAnnuli, setShowAnnuli] = useState<boolean>(true);
  const [probeMode, setProbeMode] = useState<boolean>(false);
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(null);

  // Recorded cross-dataset transfer benchmarks (populated automatically as datasets run)
  const [benchmarks, setBenchmarks] = useState<Record<string, DatasetBenchmarkSnapshot>>({});

  const loadRequestIdRef = useRef(0);

  const handleSelectBundledDataset = useCallback(async (datasetId: BundledDatasetId) => {
    const reqId = ++loadRequestIdRef.current;
    setIsPlaying(false);
    setActiveBundledId(datasetId);
    setActiveSource('png');
    setPngError(null);
    setManualProbes([]);
    setBiasIndex(0);
    setLayerMode('aligned');

    const cached = pngCacheRef.current[datasetId];
    if (cached) {
      setPngStack(cached);
      setParams(getParamsForFov(cached.fovNm));
      setIsLoadingPng(false);
      return;
    }

    const totalAssets = BUNDLED_DATASET_MAP[datasetId].assets.length;
    setIsLoadingPng(true);
    setPngProgress({ loaded: 0, total: totalAssets });

    try {
      const loaded = await loadBundledDataset(datasetId, (loadedCount, total) => {
        if (loadRequestIdRef.current === reqId) {
          setPngProgress({ loaded: loadedCount, total });
        }
      });
      if (loadRequestIdRef.current !== reqId) return;
      pngCacheRef.current[datasetId] = loaded;
      setPngStack(loaded);
      setParams(getParamsForFov(loaded.fovNm));
      setPngError(null);
    } catch (err) {
      if (loadRequestIdRef.current !== reqId) return;
      setPngError(
        err instanceof Error ? err.message : 'Failed to decode reference PNG dataset'
      );
    } finally {
      if (loadRequestIdRef.current === reqId) {
        setIsLoadingPng(false);
      }
    }
  }, []);

  // Load initial bundled Dataset 1 silently in background so Explorer is always ready
  useEffect(() => {
    void handleSelectBundledDataset('dataset1');
  }, [handleSelectBundledDataset]);

  // Re-assemble raw IBW stack synchronously whenever rawIbwWaves or ibwConfig changes
  const ibwBundle: IbwStackBundle | null = useMemo(() => {
    if (!rawIbwWaves || rawIbwWaves.length === 0) return null;
    try {
      return assembleIbwStack(rawIbwWaves, ibwConfig);
    } catch {
      return null;
    }
  }, [rawIbwWaves, ibwConfig]);

  const activePairs = activeSource === 'ibw' && ibwBundle ? ibwBundle.pairs : pngStack?.pairs ?? null;
  const activeFovNm =
    activeSource === 'ibw' && ibwBundle ? ibwBundle.fovNm : pngStack?.fovNm ?? 85.0;
  const activeDatasetLabel =
    activeSource === 'ibw' && ibwBundle
      ? ibwBundle.detectedPresetLabel
      : pngStack?.label ?? BUNDLED_DATASET_MAP[activeBundledId].label;

  // Run pure TypeScript 4-module pipeline on whichever stack is active (raw .ibw OR reference PNG)
  const output = useMemo(() => {
    if (!activePairs || activePairs.length === 0) return null;
    return runCompletePipeline(activePairs, activeFovNm, params, manualProbes);
  }, [activePairs, activeFovNm, params, manualProbes]);

  // Automatically record cross-dataset benchmark snapshot when output finishes computing
  useEffect(() => {
    if (!output) return;
    const key =
      activeSource === 'ibw' && ibwBundle
        ? `ibw_${ibwBundle.detectedPresetId ?? 'custom'}`
        : activeBundledId;
    const label =
      activeSource === 'ibw' && ibwBundle
        ? `${ibwBundle.detectedPresetLabel} (.ibw)`
        : BUNDLED_DATASET_MAP[activeBundledId]?.shortLabel ?? activeDatasetLabel;
    let maxDrift = 0;
    for (const f of output.frames) {
      maxDrift = Math.max(maxDrift, Math.hypot(f.drift.cumDxNm, f.drift.cumDyNm));
    }
    const primary = output.defects[0];
    const inGapSummary =
      primary && primary.inGapWindows.length > 0
        ? primary.inGapWindows
            .slice(0, 2)
            .map((w) => `[${w.startV.toFixed(1)}, ${w.endV.toFixed(1)} V]`)
            .join(', ')
        : '—';

    setBenchmarks((prev) => ({
      ...prev,
      [key]: {
        key,
        label,
        fovNm: output.fovNm,
        sweepOrder: output.sweepOrder,
        defectCount: output.defects.length,
        maxDriftNm: Number(maxDrift.toFixed(2)),
        maxCnr: primary?.maxCnr ?? 0,
        inGapSummary,
        jointClass: primary?.morphology.jointClassification ?? 'Unclassified',
        computeTimeMs: output.computeTimeMs,
      },
    }));
  }, [output, activeSource, ibwBundle, activeBundledId, activeDatasetLabel]);

  // Keep biasIndex & selectedDefectId valid when switching stacks or parameters
  useEffect(() => {
    if (!output) return;
    if (biasIndex >= output.frames.length) {
      setBiasIndex(0);
    }
    if (output.defects.length === 0) {
      setSelectedDefectId(null);
      return;
    }
    if (!selectedDefectId || !output.defects.some((d) => d.id === selectedDefectId)) {
      setSelectedDefectId(output.defects[0].id);
    }
  }, [output, selectedDefectId, biasIndex]);

  // Sweep playback timer
  useEffect(() => {
    if (!isPlaying || !output) return;
    const timer = window.setInterval(() => {
      setBiasIndex((prev) => (prev + 1) % output.frames.length);
    }, 320);
    return () => window.clearInterval(timer);
  }, [isPlaying, output]);

  const handleUpdateParams = (patch: Partial<PipelineParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const handleResetParams = () => {
    setParams(getParamsForFov(activeFovNm));
    setManualProbes([]);
    setProbeMode(false);
    setBiasIndex(0);
    setLayerMode('aligned');
  };

  const handleResetWorkspace = () => {
    setIsPlaying(false);
    setRawIbwWaves(null);
    setIbwConfig(DEFAULT_IBW_INGEST_CONFIG);
    setIbwError(null);
    setIbwProgress({ loaded: 0, total: 0 });
    setManualProbes([]);
    setProbeMode(false);
    setBiasIndex(0);
    setLayerMode('aligned');
    setColormap('hot');
    setShowAnnuli(true);
    void handleSelectBundledDataset('dataset1');
  };

  const handleAddManualProbe = (xNm: number, yNm: number) => {
    const nextNum = manualProbes.length + 1;
    const id = `P${nextNum}`;
    setManualProbes((prev) => [...prev, { id, label: `Probe ${id}`, xNm, yNm }]);
    setSelectedDefectId(id);
    setProbeMode(false);
  };

  const handleRemoveManualProbe = (id: string) => {
    setManualProbes((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSwitchSource = (src: 'ibw' | 'png') => {
    if (src === 'ibw' && !ibwBundle) return;
    setIsPlaying(false);
    setActiveSource(src);
    setManualProbes([]);
    setBiasIndex(0);
    setLayerMode('aligned');
    const nextFov = src === 'ibw' && ibwBundle ? ibwBundle.fovNm : pngStack?.fovNm ?? 85.0;
    setParams(getParamsForFov(nextFov));
  };

  const handleUploadIbwFiles = async (files: FileList | File[]) => {
    setIbwError(null);
    setIsPlaying(false);
    setIsLoadingIbw(true);
    setIbwProgress({ loaded: 0, total: files.length });
    try {
      const bundle = await loadIbwFileList(files, ibwConfig, (loaded, total) =>
        setIbwProgress({ loaded, total })
      );
      setRawIbwWaves(bundle.waves);
      setActiveSource('ibw');
      setParams(getParamsForFov(bundle.fovNm));
      setManualProbes([]);
      setBiasIndex(0);
      setLayerMode('aligned');
    } catch (err) {
      setIbwError(err instanceof Error ? err.message : 'Failed to parse uploaded .ibw file(s).');
    } finally {
      setIsLoadingIbw(false);
    }
  };

  const handleUploadPngFiles = async (fileList: FileList) => {
    const assets: RawScanAsset[] = Array.from(fileList).map((f) => ({
      filename: f.name,
      url: URL.createObjectURL(f),
    }));
    setPngError(null);
    setIsPlaying(false);
    setIsLoadingPng(true);
    setPngProgress({ loaded: 0, total: assets.length });
    try {
      const loaded = await loadAssetList(assets, (loadedCount, total) =>
        setPngProgress({ loaded: loadedCount, total })
      );
      setPngStack(loaded);
      setActiveSource('png');
      setParams(getParamsForFov(loaded.fovNm));
      setBiasIndex(0);
      setManualProbes([]);
    } catch (err) {
      setPngError(
        err instanceof Error
          ? err.message
          : 'Uploaded PNG filenames must include bias voltage (e.g., pos1p500V or -0.5V).'
      );
    } finally {
      setIsLoadingPng(false);
      for (const a of assets) URL.revokeObjectURL(a.url);
    }
  };

  const handleExportCsv = () => {
    if (!output) return;
    const prefix = activeSource === 'ibw' ? 'mos2_ibw' : `mos2_${activeBundledId}`;
    triggerFileDownload(`${prefix}_defect_spectra.csv`, buildSpectroscopyCsv(output), 'text/csv');
  };

  const pngFrameCount = pngStack
    ? pngStack.pairs.reduce((acc, p) => acc + (p.scan2 ? 2 : 1), 0)
    : 82;

  return (
    <div className="min-h-screen flex flex-col lab-grid-surface text-slate-900">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportCsv={handleExportCsv}
        canExport={Boolean(output)}
      />

      <main className="flex-1">
        {activeTab === 'ibw' ? (
          <IbwStudioView
            ibwBundle={ibwBundle}
            activeSource={activeSource}
            onSwitchSource={handleSwitchSource}
            activeBundledId={activeBundledId}
            onSelectBundledDataset={handleSelectBundledDataset}
            isLoadingPng={isLoadingPng}
            ibwConfig={ibwConfig}
            onUpdateIbwConfig={(patch) => setIbwConfig((prev) => ({ ...prev, ...patch }))}
            onUploadIbwFiles={handleUploadIbwFiles}
            onResetWorkspace={handleResetWorkspace}
            isLoadingIbw={isLoadingIbw}
            ibwProgress={ibwProgress}
            ibwError={ibwError}
            output={output}
            params={params}
            colormap={colormap}
            onGoToExplorer={() => setActiveTab('explorer')}
            pngFrameCount={pngFrameCount}
            pngLabel={pngStack?.label ?? BUNDLED_DATASET_MAP[activeBundledId].label}
          />
        ) : pngError && activeSource === 'png' ? (
          <div className="max-w-xl mx-auto my-16 bg-white border border-rose-200 p-6">
            <h1 className="text-base font-semibold text-rose-800">Dataset Loading Error</h1>
            <p className="text-sm text-slate-600 mt-2">{pngError}</p>
            <button
              type="button"
              onClick={() => void handleSelectBundledDataset('dataset1')}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700"
            >
              Reload Bundled Dataset
            </button>
          </div>
        ) : !output || (isLoadingPng && activeSource === 'png') ? (
          <div className="max-w-lg mx-auto my-24 bg-white border border-slate-200 p-6">
            <h1 className="text-base font-semibold text-slate-900">
              Decoding &amp; Registering cAFM Bias Stack
            </h1>
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              Ingesting frame {pngProgress.loaded} of {pngProgress.total} · Preparing 4-module ML workspace
            </p>
            <div className="mt-4 w-full h-2 bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{
                  width: `${Math.round((pngProgress.loaded / Math.max(1, pngProgress.total)) * 100)}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'explorer' && (
              <ExplorerView
                output={output}
                params={params}
                onUpdateParams={handleUpdateParams}
                onResetParams={handleResetParams}
                biasIndex={biasIndex}
                onChangeBiasIndex={(idx) => {
                  setIsPlaying(false);
                  setBiasIndex(idx);
                }}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                layerMode={layerMode}
                onChangeLayerMode={setLayerMode}
                colormap={colormap}
                onChangeColormap={setColormap}
                showAnnuli={showAnnuli}
                onToggleAnnuli={() => setShowAnnuli((s) => !s)}
                probeMode={probeMode}
                onToggleProbeMode={() => setProbeMode((p) => !p)}
                selectedDefectId={selectedDefectId}
                onSelectDefect={setSelectedDefectId}
                onAddManualProbe={handleAddManualProbe}
                onRemoveManualProbe={handleRemoveManualProbe}
                onUploadFiles={handleUploadPngFiles}
                onOpenIbwStudio={() => setActiveTab('ibw')}
                datasetLabel={activeDatasetLabel}
                activeSource={activeSource}
                activeBundledId={activeBundledId}
                onSelectBundledDataset={handleSelectBundledDataset}
                isLoadingPng={isLoadingPng}
              />
            )}
            {activeTab === 'registration' && (
              <RegistrationView
                output={output}
                params={params}
                biasIndex={biasIndex}
                onChangeBiasIndex={setBiasIndex}
                colormap={colormap}
              />
            )}
            {activeTab === 'spectroscopy' && (
              <SpectroscopyView
                output={output}
                params={params}
                onUpdateParams={handleUpdateParams}
                selectedDefectId={selectedDefectId}
                onSelectDefect={setSelectedDefectId}
                biasIndex={biasIndex}
                onChangeBiasIndex={setBiasIndex}
              />
            )}
            {activeTab === 'physics' && (
              <PhysicsView
                output={output}
                params={params}
                onUpdateParams={handleUpdateParams}
                selectedDefectId={selectedDefectId}
                onSelectDefect={setSelectedDefectId}
                biasIndex={biasIndex}
                onChangeBiasIndex={setBiasIndex}
              />
            )}
            {activeTab === 'log_transfer' && (
              <LogTransferView
                output={output}
                params={params}
                selectedDefectId={selectedDefectId}
                onSelectDefect={setSelectedDefectId}
                biasIndex={biasIndex}
                onChangeBiasIndex={setBiasIndex}
                activeSource={activeSource}
                activeBundledId={activeBundledId}
                onSelectBundledDataset={handleSelectBundledDataset}
                isLoadingPng={isLoadingPng}
                benchmarks={benchmarks}
                onOpenIbwStudio={() => setActiveTab('ibw')}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
