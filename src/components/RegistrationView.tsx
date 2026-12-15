import React, { useMemo } from 'react';
import type { ColormapName, PipelineOutput, PipelineParams } from '../pipeline/types';
import { buildDriftCsv, triggerFileDownload } from '../utils/export';
import { CafmCanvas } from './CafmCanvas';

interface RegistrationViewProps {
  output: PipelineOutput;
  params: PipelineParams;
  biasIndex: number;
  onChangeBiasIndex: (idx: number) => void;
  colormap: ColormapName;
}

export function RegistrationView({
  output,
  params,
  biasIndex,
  onChangeBiasIndex,
  colormap,
}: RegistrationViewProps) {
  const activeFrame = output.frames[biasIndex] ?? output.frames[0];

  const stats = useMemo(() => {
    let maxDx = 0;
    let maxDy = 0;
    let interpolatedCount = 0;
    let intraSum = 0;
    for (const f of output.frames) {
      maxDx = Math.max(maxDx, Math.abs(f.drift.cumDxNm));
      maxDy = Math.max(maxDy, Math.abs(f.drift.cumDyNm));
      if (f.drift.interpolated) interpolatedCount++;
      intraSum += Math.hypot(f.drift.intraDxNm, f.drift.intraDyNm);
    }
    return {
      maxDx,
      maxDy,
      interpolatedCount,
      anchoredCount: output.frames.length - interpolatedCount,
      meanIntraNm: intraSum / Math.max(1, output.frames.length),
    };
  }, [output]);

  // SVG trajectory chart geometry
  const width = 640;
  const height = 240;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const sortedFrames = useMemo(
    () => [...output.frames].sort((a, b) => a.biasV - b.biasV),
    [output.frames]
  );

  const minV = sortedFrames.length > 0 ? sortedFrames[0].biasV : -2.0;
  const maxV = sortedFrames.length > 0 ? sortedFrames[sortedFrames.length - 1].biasV : 2.0;
  const spanV = Math.max(maxV - minV, 0.2);

  const maxAbsDrift = useMemo(() => {
    let m = output.fovNm <= 20 ? 1.5 : 2.0;
    for (const f of sortedFrames) {
      m = Math.max(m, Math.abs(f.drift.cumDxNm), Math.abs(f.drift.cumDyNm));
    }
    return Number((m * 1.15).toFixed(1));
  }, [sortedFrames, output.fovNm]);

  const xScale = (v: number) => padL + ((v - minV) / spanV) * plotW;
  const yScale = (nm: number) => padT + plotH - ((nm + maxAbsDrift) / (2 * maxAbsDrift)) * plotH;
  const xTicks = [minV, minV + spanV * 0.25, minV + spanV * 0.5, minV + spanV * 0.75, maxV];

  const dxPath = sortedFrames
    .map((f, i) => `${i === 0 ? 'M' : 'L'} ${xScale(f.biasV)} ${yScale(f.drift.cumDxNm)}`)
    .join(' ');
  const dyPath = sortedFrames
    .map((f, i) => `${i === 0 ? 'M' : 'L'} ${xScale(f.biasV)} ${yScale(f.drift.cumDyNm)}`)
    .join(' ');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Module 1: Drift Correction & Scan Registration
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Intra-voltage Scan 1 / Scan 2 phase cross-correlation followed by polarity-invariant progressive registration with bandgap interpolation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => triggerFileDownload('mos2_drift_trajectory.csv', buildDriftCsv(output), 'text/csv')}
          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          Download Drift CSV
        </button>
      </div>

      {/* 4-Column Quantitative KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Anchored High-Contrast Biases</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {stats.anchoredCount}
            <span className="text-xs font-normal text-slate-400"> / {output.biasCount}</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Interpolated Gap Biases</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-amber-700 mt-1">
            {stats.interpolatedCount}
            <span className="text-xs font-normal text-slate-400"> frames</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Peak Cumulative Drift (|Δx|, |Δy|)</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {stats.maxDx.toFixed(2)}, {stats.maxDy.toFixed(2)}
            <span className="text-xs font-normal text-slate-400"> nm</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Mean Repeat-Scan Noise (σ_repeat)</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {output.meanRepeatNoise.toFixed(3)}
            <span className="text-xs font-normal text-slate-400"> {output.currentUnit}</span>
          </div>
        </div>
      </div>

      {/* Cumulative Drift Trajectory Plot + Side-by-Side Raw vs Aligned */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="bg-white border border-slate-200 p-4">
          <div className="flex items-baseline justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Cumulative Drift Vector Δx(V), Δy(V)
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Active: {activeFrame.biasV >= 0 ? '+' : ''}{activeFrame.biasV.toFixed(2)} V
            </span>
          </div>

          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto bg-white border border-slate-200">
            {/* Shaded interpolated regions */}
            {sortedFrames.map((f) => {
              if (!f.drift.interpolated) return null;
              const x = xScale(f.biasV - 0.05);
              const w = xScale(f.biasV + 0.05) - x;
              return (
                <rect key={f.biasV} x={x} y={padT} width={w} height={plotH} fill="#fef3c7" opacity={0.6} />
              );
            })}

            {/* Gridlines */}
            {[-maxAbsDrift, -maxAbsDrift / 2, 0, maxAbsDrift / 2, maxAbsDrift].map((yv, idx) => (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={yScale(yv)}
                  x2={width - padR}
                  y2={yScale(yv)}
                  stroke={yv === 0 ? '#94a3b8' : '#e2e8f0'}
                  strokeDasharray={yv === 0 ? '3 3' : undefined}
                />
                <text
                  x={padL - 6}
                  y={yScale(yv) + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#64748b"
                >
                  {yv.toFixed(1)}
                </text>
              </g>
            ))}

            <path d={dxPath} fill="none" stroke="#2563eb" strokeWidth={2.2} />
            <path d={dyPath} fill="none" stroke="#dc2626" strokeWidth={2.0} strokeDasharray="5 3" />

            {/* Markers distinguishing anchored vs interpolated */}
            {sortedFrames.map((f) => (
              <g key={f.biasV}>
                <circle
                  cx={xScale(f.biasV)}
                  cy={yScale(f.drift.cumDxNm)}
                  r={f.drift.interpolated ? 2.1 : 3.0}
                  fill={f.drift.interpolated ? '#ffffff' : '#2563eb'}
                  stroke="#2563eb"
                  strokeWidth={1.2}
                />
                <circle
                  cx={xScale(f.biasV)}
                  cy={yScale(f.drift.cumDyNm)}
                  r={f.drift.interpolated ? 2.1 : 2.8}
                  fill={f.drift.interpolated ? '#ffffff' : '#dc2626'}
                  stroke="#dc2626"
                  strokeWidth={1.2}
                />
              </g>
            ))}

            {/* Active bias cursor */}
            <line
              x1={xScale(activeFrame.biasV)}
              y1={padT}
              x2={xScale(activeFrame.biasV)}
              y2={padT + plotH}
              stroke="#0f172a"
              strokeWidth={1.2}
            />

            {xTicks.map((v, idx) => (
              <text
                key={idx}
                x={xScale(v)}
                y={padT + plotH + 16}
                textAnchor="middle"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fill="#64748b"
              >
                {v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)} V
              </text>
            ))}
            <text
              x={13}
              y={padT + plotH / 2}
              textAnchor="middle"
              fontSize="10.5"
              fill="#475569"
              transform={`rotate(-90 13 ${padT + plotH / 2})`}
            >
              Drift (nm)
            </text>
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-2 text-xs text-slate-600">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-blue-600 inline-block" /> Δx (nm)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-red-600 inline-block" /> Δy (nm)
              </span>
            </div>
            <span className="text-amber-800">Shaded: Low-contrast interpolated gap</span>
          </div>

          {/* Scrubber right underneath for visual drift inspection */}
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="reg-bias-slider" className="font-medium text-slate-700">
                Inspect Bias Frame Comparison
              </label>
              <span className="font-mono tabular-nums text-blue-600 font-semibold">
                {activeFrame.biasV >= 0 ? '+' : ''}{activeFrame.biasV.toFixed(2)} V
              </span>
            </div>
            <input
              id="reg-bias-slider"
              type="range"
              min={0}
              max={output.frames.length - 1}
              value={biasIndex}
              onChange={(e) => onChangeBiasIndex(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        {/* Side-by-Side Raw Scan 1 vs Aligned Averaged Comparison */}
        <div className="bg-white border border-slate-200 p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Visual Alignment Check · Raw Scan 1 vs. Registered Pair Average
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <CafmCanvas
              data={activeFrame.raw1}
              size={output.size}
              fovNm={output.fovNm}
              colormap={colormap}
              biasIndex={biasIndex}
              title="Raw Scan 1"
              subtitle="Pre-registration frame"
              defects={output.defects}
              selectedDefectId={null}
              showAnnuli={false}
              r1CoreNm={params.r1CoreNm}
              r2InnerNm={params.r2InnerNm}
              r3OuterNm={params.r3OuterNm}
              compact
              testId="reg-raw-canvas"
            />
            <CafmCanvas
              data={activeFrame.aligned}
              size={output.size}
              fovNm={output.fovNm}
              colormap={colormap}
              biasIndex={biasIndex}
              title="Aligned & Denoised"
              subtitle={`Δx ${activeFrame.drift.cumDxNm.toFixed(2)}, Δy ${activeFrame.drift.cumDyNm.toFixed(2)} nm`}
              defects={output.defects}
              selectedDefectId={output.defects[0]?.id ?? null}
              showAnnuli={true}
              r1CoreNm={params.r1CoreNm}
              r2InnerNm={params.r2InnerNm}
              r3OuterNm={params.r3OuterNm}
              compact
              testId="reg-aligned-canvas"
            />
          </div>
        </div>
      </div>

      {/* Registration Telemetry Table */}
      <div className="bg-white border border-slate-200">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-baseline justify-between">
          <h2 className="text-xs font-semibold text-slate-800">
            Per-Voltage Registration Log ({output.biasCount} Bias Points · {output.sweepOrder === 'ascending' ? 'Reverse Sweep −V → +V' : 'Forward Sweep +V → −V'})
          </h2>
          <span className="text-[11px] font-mono text-slate-500">Click any bias row to inspect frames</span>
        </div>
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 px-3">Bias V</th>
                <th className="py-2 px-3">Intra Δx (nm)</th>
                <th className="py-2 px-3">Intra Δy (nm)</th>
                <th className="py-2 px-3">Cum. Δx (nm)</th>
                <th className="py-2 px-3">Cum. Δy (nm)</th>
                <th className="py-2 px-3">Confidence</th>
                <th className="py-2 px-3">Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {output.frames.map((f, idx) => (
                <tr
                  key={f.biasV}
                  onClick={() => onChangeBiasIndex(idx)}
                  className={`cursor-pointer ${
                    idx === biasIndex ? 'bg-blue-50/70 font-semibold' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-1.5 px-3 text-slate-900">
                    {f.biasV >= 0 ? '+' : ''}{f.biasV.toFixed(2)} V
                  </td>
                  <td className="py-1.5 px-3 text-slate-600">{f.drift.intraDxNm.toFixed(2)}</td>
                  <td className="py-1.5 px-3 text-slate-600">{f.drift.intraDyNm.toFixed(2)}</td>
                  <td className="py-1.5 px-3 text-slate-800">{f.drift.cumDxNm.toFixed(2)}</td>
                  <td className="py-1.5 px-3 text-slate-800">{f.drift.cumDyNm.toFixed(2)}</td>
                  <td className="py-1.5 px-3 text-slate-600">{f.drift.interConfidence.toFixed(3)}</td>
                  <td className="py-1.5 px-3 font-sans">
                    {f.drift.registrationSource === 'topography' ? (
                      <span className="text-blue-700 font-medium">● Topo-locked</span>
                    ) : f.drift.interpolated ? (
                      <span className="text-amber-700">▲ Interpolated gap</span>
                    ) : (
                      <span className="text-emerald-700">● Phase-locked</span>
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
