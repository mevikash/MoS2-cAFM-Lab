import React, { useMemo } from 'react';
import type { PipelineOutput, PipelineParams } from '../pipeline/types';
import { SpectraChart } from './SpectraChart';

interface PhysicsViewProps {
  output: PipelineOutput;
  params: PipelineParams;
  onUpdateParams: (patch: Partial<PipelineParams>) => void;
  selectedDefectId: string | null;
  onSelectDefect: (id: string) => void;
  biasIndex: number;
  onChangeBiasIndex: (idx: number) => void;
}

export function PhysicsView({
  output,
  params,
  onUpdateParams,
  selectedDefectId,
  onSelectDefect,
  biasIndex,
  onChangeBiasIndex,
}: PhysicsViewProps) {
  const activeFrame = output.frames[biasIndex] ?? output.frames[0];
  const activeDefect =
    output.defects.find((d) => d.id === selectedDefectId) ?? output.defects[0] ?? null;

  const handleSelectBiasV = (v: number) => {
    const idx = output.frames.findIndex((f) => Math.abs(f.biasV - v) < 1e-4);
    if (idx >= 0) onChangeBiasIndex(idx);
  };

  // PCA 2D scatter plot bounds
  const pcaPoints = useMemo(() => {
    const all = [
      ...output.defects.map((d) => ({
        id: d.id,
        label: d.label,
        x: d.pcaCoords[0],
        y: d.pcaCoords[1],
        clusterId: d.clusterId,
        clusterLabel: d.clusterLabel,
        isTerrace: false,
        color:
          output.clusters.find((c) => c.clusterId === d.clusterId)?.color ?? d.color,
      })),
      ...output.terraceSamples.map((t) => ({
        id: t.id,
        label: t.label,
        x: t.pcaCoords[0],
        y: t.pcaCoords[1],
        clusterId: t.clusterId,
        clusterLabel: t.clusterLabel,
        isTerrace: true,
        color: '#64748b',
      })),
    ];

    let maxAbsX = 0.25;
    let maxAbsY = 0.25;
    for (const p of all) {
      maxAbsX = Math.max(maxAbsX, Math.abs(p.x));
      maxAbsY = Math.max(maxAbsY, Math.abs(p.y));
    }
    return {
      all,
      boundX: maxAbsX * 1.25,
      boundY: maxAbsY * 1.25,
    };
  }, [output]);

  const scatterW = 460;
  const scatterH = 290;
  const pad = 42;
  const sx = (v: number) => pad + ((v + pcaPoints.boundX) / (2 * pcaPoints.boundX)) * (scatterW - 2 * pad);
  const sy = (v: number) => scatterH - pad - ((v + pcaPoints.boundY) / (2 * pcaPoints.boundY)) * (scatterH - 2 * pad);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Module 4: Differential Conductance (dI/dV LDOS) & Defect Taxonomy
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Savitzky–Golay numerical dI/dV and normalized (dI/dV)/(I/V) spectra pinpoint MoS₂ mid-gap defect states, paired with unsupervised PCA + K-Means clustering.
          </p>
        </div>

        {/* SavGol Window & Cluster K controls */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="savgol-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              SavGol Window
            </label>
            <select
              id="savgol-select"
              value={params.savgolWindow}
              onChange={(e) => onUpdateParams({ savgolWindow: Number(e.target.value) as 5 | 7 | 9 })}
              className="text-xs font-mono bg-white border border-slate-300 rounded px-2 py-1 text-slate-800"
            >
              <option value={5}>5 pts (0.5 V)</option>
              <option value={7}>7 pts (0.7 V)</option>
              <option value={9}>9 pts (0.9 V)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="kmeans-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              K-Means Clusters
            </label>
            <select
              id="kmeans-select"
              value={params.clusterK}
              onChange={(e) => onUpdateParams({ clusterK: Number(e.target.value) as 2 | 3 })}
              className="text-xs font-mono bg-white border border-slate-300 rounded px-2 py-1 text-slate-800"
            >
              <option value={2}>k = 2</option>
              <option value={3}>k = 3</option>
            </select>
          </div>
        </div>
      </div>

      {/* Defect switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
          {output.defects.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onSelectDefect(d.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                activeDefect?.id === d.id
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        {activeDefect && (
          <div className="text-xs font-mono text-slate-600">
            Assigned species: <span className="font-semibold text-slate-900">{activeDefect.clusterLabel}</span>
            {activeDefect.topoDeltaNm !== undefined && (
              <span className="ml-2 text-slate-500">
                · Topo Δh {activeDefect.topoDeltaNm >= 0 ? '+' : ''}{(activeDefect.topoDeltaNm * 1000).toFixed(0)} pm ({activeDefect.topoSignature})
              </span>
            )}
          </div>
        )}
      </div>

      {/* dI/dV LDOS & Normalized Conductance */}
      {activeDefect && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 p-4">
            <SpectraChart
              defects={output.defects}
              activeDefectId={activeDefect.id}
              quantity="didv"
              activeBiasV={activeFrame.biasV}
              cnrThreshold={params.cnrThreshold}
              onSelectBiasV={handleSelectBiasV}
              height={250}
              title={`Numerical Differential Conductance dI_diff/dV (∝ LDOS)`}
              yAxisLabel={`dI/dV (${output.currentUnit}/V)`}
              showInGapPeaks={true}
            />
          </div>

          <div className="bg-white border border-slate-200 p-4">
            <SpectraChart
              defects={output.defects}
              activeDefectId={activeDefect.id}
              quantity="norm_conductance"
              activeBiasV={activeFrame.biasV}
              cnrThreshold={params.cnrThreshold}
              onSelectBiasV={handleSelectBiasV}
              height={250}
              title="Normalized Conductance (dI/dV) / (|I/V| + ε)"
              yAxisLabel="Norm. Conductance"
              showInGapPeaks={true}
            />
          </div>
        </div>
      )}

      {/* Unsupervised Defect Taxonomy: 2D PCA Embedding + Cluster Summary & Mid-Gap States */}
      <div className="grid grid-cols-1 lg:grid-cols-[480px_1fr] gap-6 items-start">
        <div className="bg-white border border-slate-200 p-4">
          <div className="flex items-baseline justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-900">
              2D PCA Spectral Embedding (K-Means, k={params.clusterK})
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              PC1 {(output.pcaVarianceExplained[0] * 100).toFixed(1)}% · PC2 {(output.pcaVarianceExplained[1] * 100).toFixed(1)}%
            </span>
          </div>

          <svg
            viewBox={`0 0 ${scatterW} ${scatterH}`}
            className="w-full h-auto bg-white border border-slate-200"
            role="img"
            aria-label="2D PCA embedding of defect and terrace spectra"
          >
            {/* Zero axes */}
            <line
              x1={pad}
              y1={sy(0)}
              x2={scatterW - pad}
              y2={sy(0)}
              stroke="#cbd5e1"
              strokeDasharray="3 3"
            />
            <line
              x1={sx(0)}
              y1={pad}
              x2={sx(0)}
              y2={scatterH - pad}
              stroke="#cbd5e1"
              strokeDasharray="3 3"
            />

            {/* Points */}
            {pcaPoints.all.map((p, idx) => {
              const cx = sx(p.x);
              const cy = sy(p.y);
              const isSelected = p.id === activeDefect?.id;
              const terraceIdx = p.isTerrace ? idx - output.defects.length : 0;
              return (
                <g
                  key={p.id}
                  className={!p.isTerrace ? 'cursor-pointer' : undefined}
                  onClick={() => {
                    if (!p.isTerrace) onSelectDefect(p.id);
                  }}
                >
                  {p.isTerrace ? (
                    <rect
                      x={cx - 4}
                      y={cy - 4}
                      width={8}
                      height={8}
                      fill="#e2e8f0"
                      stroke="#64748b"
                      strokeWidth={1.2}
                    />
                  ) : (
                    <>
                      {isSelected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={10.5}
                          fill="none"
                          stroke={p.color}
                          strokeWidth={1.5}
                          strokeDasharray="2 2"
                        />
                      )}
                      <circle cx={cx} cy={cy} r={6.5} fill={p.color} stroke="#ffffff" strokeWidth={1.5} />
                    </>
                  )}
                  {(!p.isTerrace || terraceIdx === 0) && (
                    <text
                      x={cx + (p.isTerrace ? 10 : 10)}
                      y={cy + (p.isTerrace ? -10 : 3.5)}
                      fontSize="10.5"
                      fontFamily="IBM Plex Mono, monospace"
                      fontWeight={p.isTerrace ? '500' : '600'}
                      fill={p.isTerrace ? '#64748b' : '#0f172a'}
                    >
                      {p.isTerrace ? `T1–T${output.terraceSamples.length}` : p.id}
                    </text>
                  )}
                </g>
              );
            })}

            <text
              x={scatterW / 2}
              y={scatterH - 10}
              textAnchor="middle"
              fontSize="10.5"
              fill="#475569"
            >
              Principal Component 1 ({(output.pcaVarianceExplained[0] * 100).toFixed(1)}% var)
            </text>
            <text
              x={14}
              y={scatterH / 2}
              textAnchor="middle"
              fontSize="10.5"
              fill="#475569"
              transform={`rotate(-90 14 ${scatterH / 2})`}
            >
              PC 2 ({(output.pcaVarianceExplained[1] * 100).toFixed(1)}%)
            </text>
          </svg>

          <div className="flex items-center gap-4 mt-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Tracked Defects
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-200 border border-slate-500 inline-block" /> Pristine MoS₂ Terrace References
            </span>
          </div>
        </div>

        {/* Cluster Taxonomy & Detected In-Gap States Breakdown */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 divide-y divide-slate-200">
            <div className="px-4 py-2.5 bg-slate-50">
              <h2 className="text-xs font-semibold text-slate-800">
                Identified Electronic Species Clusters
              </h2>
            </div>
            {output.clusters.map((c) => (
              <div key={c.clusterId} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: c.color }} />
                    <h3 className="text-sm font-semibold text-slate-900">{c.label}</h3>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{c.description}</p>
                </div>
                <div className="text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap shrink-0">
                  {c.memberCount} {c.memberCount === 1 ? 'site' : 'sites'}
                </div>
              </div>
            ))}
          </div>

          {/* Detected Mid-Gap State Onsets */}
          <div className="bg-white border border-slate-200">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50">
              <h2 className="text-xs font-semibold text-slate-800">
                Detected In-Gap State Resonances (|V| ≤ 1.85 V)
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {output.defects.map((d) => (
                <div key={d.id} className="p-3.5 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">{d.label}</span>
                    <span className="text-slate-500">{d.clusterLabel}</span>
                  </div>
                  {d.inGapPeaks.length > 0 ? (
                    <ul className="mt-1.5 space-y-1 font-mono tabular-nums text-slate-700">
                      {d.inGapPeaks.map((pk, idx) => (
                        <li key={idx}>
                          {pk.label} · |dI/dV| = {pk.magnitude.toFixed(3)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-slate-500">No prominent reliable mid-gap dI/dV peak detected.</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
