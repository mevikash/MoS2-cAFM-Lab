import React from 'react';
import type { PipelineOutput, PipelineParams } from '../pipeline/types';
import { SpectraChart } from './SpectraChart';

interface SpectroscopyViewProps {
  output: PipelineOutput;
  params: PipelineParams;
  onUpdateParams: (patch: Partial<PipelineParams>) => void;
  selectedDefectId: string | null;
  onSelectDefect: (id: string) => void;
  biasIndex: number;
  onChangeBiasIndex: (idx: number) => void;
}

export function SpectroscopyView({
  output,
  params,
  onUpdateParams,
  selectedDefectId,
  onSelectDefect,
  biasIndex,
  onChangeBiasIndex,
}: SpectroscopyViewProps) {
  const activeFrame = output.frames[biasIndex] ?? output.frames[0];
  const activeDefect =
    output.defects.find((d) => d.id === selectedDefectId) ?? output.defects[0] ?? null;

  const handleSelectBiasV = (v: number) => {
    const idx = output.frames.findIndex((f) => Math.abs(f.biasV - v) < 1e-4);
    if (idx >= 0) onChangeBiasIndex(idx);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Module 3: Local I–V Extraction & CNR Reliability Flagging
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Concentric aperture sampling (r₁ core vs. r₂–r₃ local MoS₂ terrace annulus) with automated Contrast-to-Noise Ratio flagging across the bandgap.
          </p>
        </div>

        {/* Defect Selector Tabs */}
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
      </div>

      {/* Concentric Annulus Geometry Controls + Schematic */}
      <div className="bg-white border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
        {/* Clean inline SVG schematic of concentric r1, r2, r3 */}
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 120 120" className="w-32 h-32" role="img" aria-label="Concentric annulus geometry diagram">
            <circle cx={60} cy={60} r={50} fill="#fef3c7" stroke="#d97706" strokeWidth={1.5} />
            <circle cx={60} cy={60} r={30} fill="#ffffff" stroke="#d97706" strokeWidth={1.2} strokeDasharray="3 2" />
            <circle cx={60} cy={60} r={16} fill="#dbeafe" stroke="#2563eb" strokeWidth={1.6} />
            <text x={60} y={63} textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="#1d4ed8" fontWeight="600">
              r₁
            </text>
            <text x={60} y={24} textAnchor="middle" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" fill="#b45309">
              r₂–r₃ bg
            </text>
          </svg>
          <span className="text-[11px] font-mono text-slate-500 mt-1">
            I_diff = μ(r₁) − μ(r₂..r₃)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-r1" className="font-medium text-slate-700">Core r₁</label>
              <span className="font-mono tabular-nums text-slate-900">{params.r1CoreNm.toFixed(1)} nm</span>
            </div>
            <input
              id="spec-r1"
              type="range"
              min={Number(Math.max(0.3, 2.5 * (output.fovNm / 85)).toFixed(1))}
              max={Number(Math.max(2.0, 7.5 * (output.fovNm / 85)).toFixed(1))}
              step={output.fovNm <= 20 ? 0.1 : 0.5}
              value={params.r1CoreNm}
              onChange={(e) => {
                const v = Number(e.target.value);
                const gap = output.fovNm <= 20 ? 0.4 : 2.0;
                onUpdateParams({ r1CoreNm: v, r2InnerNm: Math.max(params.r2InnerNm, Number((v + gap).toFixed(1))) });
              }}
              className="w-full accent-blue-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-r2" className="font-medium text-slate-700">Buffer Inner r₂</label>
              <span className="font-mono tabular-nums text-slate-900">{params.r2InnerNm.toFixed(1)} nm</span>
            </div>
            <input
              id="spec-r2"
              type="range"
              min={Number(Math.max(params.r1CoreNm + (output.fovNm <= 20 ? 0.3 : 1.5), 0.8).toFixed(1))}
              max={Number(Math.max(3.5, 13.0 * (output.fovNm / 85)).toFixed(1))}
              step={output.fovNm <= 20 ? 0.1 : 0.5}
              value={params.r2InnerNm}
              onChange={(e) => {
                const v = Number(e.target.value);
                const gap = output.fovNm <= 20 ? 0.5 : 3.0;
                onUpdateParams({ r2InnerNm: v, r3OuterNm: Math.max(params.r3OuterNm, Number((v + gap).toFixed(1))) });
              }}
              className="w-full accent-blue-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-r3" className="font-medium text-slate-700">Annulus Outer r₃</label>
              <span className="font-mono tabular-nums text-slate-900">{params.r3OuterNm.toFixed(1)} nm</span>
            </div>
            <input
              id="spec-r3"
              type="range"
              min={Number(Math.max(params.r2InnerNm + (output.fovNm <= 20 ? 0.4 : 2.5), 1.4).toFixed(1))}
              max={Number(Math.max(4.8, 24.0 * (output.fovNm / 85)).toFixed(1))}
              step={output.fovNm <= 20 ? 0.1 : 0.5}
              value={params.r3OuterNm}
              onChange={(e) => onUpdateParams({ r3OuterNm: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-cnr" className="font-medium text-slate-700">CNR Cutoff</label>
              <span className="font-mono tabular-nums text-amber-700 font-semibold">{params.cnrThreshold.toFixed(1)}</span>
            </div>
            <input
              id="spec-cnr"
              type="range"
              min={1.0}
              max={4.0}
              step={0.2}
              value={params.cnrThreshold}
              onChange={(e) => onUpdateParams({ cnrThreshold: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Main Spectroscopy Charts Grid */}
      {activeDefect && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 p-4">
            <SpectraChart
              defects={output.defects}
              activeDefectId={activeDefect.id}
              quantity="idiff"
              activeBiasV={activeFrame.biasV}
              cnrThreshold={params.cnrThreshold}
              onSelectBiasV={handleSelectBiasV}
              height={250}
              title={`Local Background-Subtracted I_diff(V) Across All Defects (${output.currentUnit})`}
              yAxisLabel={`I_diff (${output.currentUnit})`}
            />
          </div>

          <div className="bg-white border border-slate-200 p-4">
            <SpectraChart
              defects={[activeDefect]}
              activeDefectId={activeDefect.id}
              quantity="raw_pair"
              activeBiasV={activeFrame.biasV}
              cnrThreshold={params.cnrThreshold}
              onSelectBiasV={handleSelectBiasV}
              height={250}
              title={`Core I_defect(V) vs. Local Terrace I_bg(V) · ${activeDefect.label} (${output.currentUnit})`}
              yAxisLabel={`Current (${output.currentUnit})`}
            />
          </div>

          <div className="bg-white border border-slate-200 p-4 lg:col-span-2">
            <SpectraChart
              defects={[activeDefect]}
              activeDefectId={activeDefect.id}
              quantity="cnr"
              activeBiasV={activeFrame.biasV}
              cnrThreshold={params.cnrThreshold}
              onSelectBiasV={handleSelectBiasV}
              height={220}
              viewWidth={1180}
              title={`Contrast-to-Noise Ratio CNR(V) = |μ_defect − μ_bg| / σ_bg · ${activeDefect.label}`}
              yAxisLabel="CNR"
              showUnreliableShading={false}
            />
          </div>
        </div>
      )}

      {/* Automated Reliability & Overlap Audit Summary */}
      <div className="bg-white border border-slate-200">
        <div className="px-4 py-2.5 border-b border-slate-200">
          <h2 className="text-xs font-semibold text-slate-800">
            Automated Reliability & Overlap Audit (CNR Threshold = {params.cnrThreshold.toFixed(1)})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-2 px-3">Defect</th>
                <th className="py-2 px-3">Reliable Biases</th>
                <th className="py-2 px-3">Flagged Unreliable / Indistinguishable Bias Intervals</th>
                <th className="py-2 px-3">Annulus Overlap Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {output.defects.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {d.label} ({d.masterXNm.toFixed(1)}, {d.masterYNm.toFixed(1)} nm)
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {d.reliableCount} / {output.biasCount} ({Math.round((d.reliableCount / output.biasCount) * 100)}%)
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-amber-800">
                    {d.unreliableRanges.length === 0
                      ? 'None (all voltages reliable)'
                      : d.unreliableRanges
                          .map(
                            (r) =>
                              `[${r.startV >= 0 ? '+' : ''}${r.startV.toFixed(1)} V, ${r.endV >= 0 ? '+' : ''}${r.endV.toFixed(1)} V]`
                          )
                          .join(' · ')}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {d.overlappingNeighborIds.length > 0 ? (
                      <span className="text-amber-700 font-medium">
                        ▲ Excluded {d.overlappingNeighborIds.join(', ')} from annulus
                      </span>
                    ) : (
                      <span className="text-emerald-700">● Clean local annulus</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
