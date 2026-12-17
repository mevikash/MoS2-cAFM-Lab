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
    <div className="max-w-[1360px] mx-auto px-5 sm:px-8 pt-8 pb-8 space-y-10">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5E5E5]">
        <div>
          <p className="kicker">Module 3</p>
          <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.01em] text-[#1A1A1A] mt-1">
            Local I–V Extraction &amp; CNR Reliability Flagging
          </h1>
          <p className="font-serif text-[15px] text-[#525252] mt-1.5 prose-measure">
            Concentric aperture sampling (r₁ core versus r₂–r₃ local MoS₂ terrace annulus) with
            automated contrast-to-noise ratio flagging across the bandgap.
          </p>
        </div>

        {/* Defect Selector Tabs */}
        <div className="flex items-center border border-[#C9C6BE] divide-x divide-[#C9C6BE] overflow-x-auto">
          {output.defects.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onSelectDefect(d.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                activeDefect?.id === d.id
                  ? 'bg-[#1E3A5F] text-white font-medium'
                  : 'text-[#525252] hover:text-[#1A1A1A]'
              }`}
            >
              <span
                className="w-2 h-2 inline-block shrink-0"
                style={{
                  backgroundColor: d.color,
                  outline: activeDefect?.id === d.id ? '1px solid rgba(255,255,255,0.75)' : 'none',
                }}
              />
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Concentric Annulus Geometry Controls + Schematic */}
      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-8 items-center pb-8 border-b border-[#E5E5E5]">
        <figure className="flex flex-col items-center m-0">
          <svg viewBox="0 0 120 120" className="w-28 h-28" role="img" aria-label="Concentric annulus geometry diagram">
            <circle cx={60} cy={60} r={48} fill="#F6EBD8" stroke="#B4690E" strokeWidth={1.25} />
            <circle cx={60} cy={60} r={29} fill="#FAF9F6" stroke="#B4690E" strokeWidth={1} strokeDasharray="3 2" />
            <circle cx={60} cy={60} r={15} fill="#DCE8F5" stroke="#1D4E89" strokeWidth={1.5} />
            <text x={60} y={63} textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="#1D4E89" fontWeight="600">
              r₁
            </text>
            <text x={60} y={24} textAnchor="middle" fontSize="8" fontFamily="IBM Plex Mono, monospace" fill="#8A510B">
              r₂–r₃ bg
            </text>
          </svg>
          <span className="text-[11px] font-mono text-[#525252] mt-1.5">
            I_diff = μ(r₁) − μ(r₂..r₃)
          </span>
        </figure>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-r1" className="text-[#525252]">Core r₁</label>
              <span className="font-mono tabular-nums text-[#1A1A1A]">{params.r1CoreNm.toFixed(1)} nm</span>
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
              className="w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-r2" className="text-[#525252]">Buffer inner r₂</label>
              <span className="font-mono tabular-nums text-[#1A1A1A]">{params.r2InnerNm.toFixed(1)} nm</span>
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
              className="w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-r3" className="text-[#525252]">Annulus outer r₃</label>
              <span className="font-mono tabular-nums text-[#1A1A1A]">{params.r3OuterNm.toFixed(1)} nm</span>
            </div>
            <input
              id="spec-r3"
              type="range"
              min={Number(Math.max(params.r2InnerNm + (output.fovNm <= 20 ? 0.4 : 2.5), 1.4).toFixed(1))}
              max={Number(Math.max(4.8, 24.0 * (output.fovNm / 85)).toFixed(1))}
              step={output.fovNm <= 20 ? 0.1 : 0.5}
              value={params.r3OuterNm}
              onChange={(e) => onUpdateParams({ r3OuterNm: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="spec-cnr" className="text-[#525252]">CNR cutoff</label>
              <span className="font-mono tabular-nums text-[#1E3A5F] font-medium">{params.cnrThreshold.toFixed(1)}</span>
            </div>
            <input
              id="spec-cnr"
              type="range"
              min={1.0}
              max={4.0}
              step={0.2}
              value={params.cnrThreshold}
              onChange={(e) => onUpdateParams({ cnrThreshold: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>
      </div>

      {/* Main Spectroscopy Charts Grid */}
      {activeDefect && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 pb-10 border-b border-[#E5E5E5]">
          <SpectraChart
            defects={output.defects}
            activeDefectId={activeDefect.id}
            quantity="idiff"
            activeBiasV={activeFrame.biasV}
            cnrThreshold={params.cnrThreshold}
            onSelectBiasV={handleSelectBiasV}
            height={250}
            title={`Local Background-Subtracted I_diff(V) Across All Defects`}
            yAxisLabel={`I_diff (${output.currentUnit})`}
            figureLabel="Figure 1."
            caption={`Differential current curves extracted across all tracked sites, with ${activeDefect.label} emphasized. Each site retains its assigned color across maps and spectra.`}
          />

          <SpectraChart
            defects={[activeDefect]}
            activeDefectId={activeDefect.id}
            quantity="raw_pair"
            activeBiasV={activeFrame.biasV}
            cnrThreshold={params.cnrThreshold}
            onSelectBiasV={handleSelectBiasV}
            height={250}
            title={`Core I_defect(V) vs. Local Terrace I_bg(V) · ${activeDefect.label}`}
            yAxisLabel={`Current (${output.currentUnit})`}
            figureLabel="Figure 2."
            caption={`Raw core current averaged inside r₁ = ${params.r1CoreNm.toFixed(1)} nm compared directly against the surrounding MoS₂ terrace background (r₂–r₃).`}
          />

          <div className="lg:col-span-2 pt-2">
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
              figureLabel="Figure 3."
              caption={`Bias-resolved contrast-to-noise ratio for ${activeDefect.label}. The dashed horizontal line marks the active reliability cutoff (CNR = ${params.cnrThreshold.toFixed(1)}).`}
            />
          </div>
        </div>
      )}

      {/* Automated Reliability & Overlap Audit Table */}
      <div>
        <div className="mb-3">
          <p className="kicker text-[10.5px]">Table 1</p>
          <h2 className="font-serif text-xl font-medium text-[#1A1A1A] mt-0.5">
            Automated Reliability &amp; Overlap Audit (CNR ≥ {params.cnrThreshold.toFixed(1)})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="booktabs">
            <thead>
              <tr>
                <th>Defect</th>
                <th className="num">Reliable Biases</th>
                <th>Flagged Unreliable Bias Intervals</th>
                <th>Annulus Overlap Status</th>
              </tr>
            </thead>
            <tbody>
              {output.defects.map((d) => (
                <tr key={d.id}>
                  <td className="font-mono font-medium text-[#1A1A1A] whitespace-nowrap">
                    <span
                      className="w-2 h-2 inline-block mr-2 align-middle"
                      style={{ backgroundColor: d.color }}
                    />
                    {d.label} ({d.masterXNm.toFixed(1)}, {d.masterYNm.toFixed(1)} nm)
                  </td>
                  <td className="num whitespace-nowrap">
                    {d.reliableCount}/{output.biasCount} ({Math.round((d.reliableCount / output.biasCount) * 100)}%)
                  </td>
                  <td className="font-mono tabular-nums text-[#8A510B]">
                    {d.unreliableRanges.length === 0
                      ? 'None (all voltages reliable)'
                      : d.unreliableRanges
                          .map(
                            (r) =>
                              `[${r.startV >= 0 ? '+' : ''}${r.startV.toFixed(1)} V, ${r.endV >= 0 ? '+' : ''}${r.endV.toFixed(1)} V]`
                          )
                          .join(' · ')}
                  </td>
                  <td className="whitespace-nowrap">
                    {d.overlappingNeighborIds.length > 0 ? (
                      <span className="text-[#B4690E] font-medium">
                        Excluded {d.overlappingNeighborIds.join(', ')} from annulus
                      </span>
                    ) : (
                      <span className="text-[#0F766E]">Clean local annulus</span>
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
