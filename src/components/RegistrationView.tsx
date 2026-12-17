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

  const width = 640;
  const height = 240;
  const padL = 48;
  const padR = 38;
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

  const lastFrame = sortedFrames[sortedFrames.length - 1];
  const dxEndY = lastFrame ? yScale(lastFrame.drift.cumDxNm) : padT;
  const dyEndY = lastFrame ? yScale(lastFrame.drift.cumDyNm) : padT + 14;
  const labelsClose = Math.abs(dxEndY - dyEndY) < 11;

  return (
    <div className="max-w-[1360px] mx-auto px-5 sm:px-8 pt-8 pb-8 space-y-10">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5E5E5]">
        <div>
          <p className="kicker">Module 1</p>
          <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.01em] text-[#1A1A1A] mt-1">
            Drift Correction &amp; Scan Registration
          </h1>
          <p className="font-serif text-[15px] text-[#525252] mt-1.5 prose-measure">
            Intra-voltage Scan 1 / Scan 2 phase cross-correlation followed by polarity-invariant
            progressive registration with linear bandgap interpolation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => triggerFileDownload('mos2_drift_trajectory.csv', buildDriftCsv(output), 'text/csv')}
          className="px-3.5 py-1.5 text-xs text-[#1A1A1A] border border-[#1A1A1A] hover:bg-[#1E3A5F] hover:text-white hover:border-[#1E3A5F] transition-colors whitespace-nowrap"
        >
          Download Drift CSV
        </button>
      </div>

      {/* 4-Column Quantitative KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-[#E5E5E5]">
        <div>
          <div className="kicker text-[10.5px]">Anchored High-Contrast</div>
          <div className="text-2xl font-mono font-medium tabular-nums text-[#1A1A1A] mt-1.5">
            {stats.anchoredCount}
            <span className="text-xs font-normal text-[#525252]"> / {output.biasCount}</span>
          </div>
        </div>
        <div>
          <div className="kicker text-[10.5px]">Interpolated Gap Biases</div>
          <div className="text-2xl font-mono font-medium tabular-nums text-[#1A1A1A] mt-1.5">
            {stats.interpolatedCount}
            <span className="text-xs font-normal text-[#525252]"> frames</span>
          </div>
        </div>
        <div>
          <div className="kicker text-[10.5px]">Peak Drift (|Δx|, |Δy|)</div>
          <div className="text-2xl font-mono font-medium tabular-nums text-[#1A1A1A] mt-1.5">
            {stats.maxDx.toFixed(2)}, {stats.maxDy.toFixed(2)}
            <span className="text-xs font-normal text-[#525252]"> nm</span>
          </div>
        </div>
        <div>
          <div className="kicker text-[10.5px]">Mean Repeat Noise (σ_repeat)</div>
          <div className="text-2xl font-mono font-medium tabular-nums text-[#1A1A1A] mt-1.5">
            {output.meanRepeatNoise.toFixed(3)}
            <span className="text-xs font-normal text-[#525252]"> {output.currentUnit}</span>
          </div>
        </div>
      </div>

      {/* Cumulative Drift Trajectory Plot + Side-by-Side Raw vs Aligned */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start pb-10 border-b border-[#E5E5E5]">
        <figure className="m-0">
          <div className="flex items-baseline justify-between mb-2">
            <h3 className="text-[13px] font-medium text-[#1A1A1A]">
              Cumulative Drift Vector Δx(V), Δy(V)
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-[#525252]">
              Active: {activeFrame.biasV >= 0 ? '+' : ''}{activeFrame.biasV.toFixed(2)} V
            </span>
          </div>

          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto bg-transparent overflow-visible">
            {/* Shaded interpolated regions */}
            {sortedFrames.map((f) => {
              if (!f.drift.interpolated) return null;
              const x = xScale(f.biasV - 0.05);
              const w = xScale(f.biasV + 0.05) - x;
              return (
                <rect key={f.biasV} x={x} y={padT} width={w} height={plotH} fill="#F6EBD8" opacity={0.8} />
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
                  stroke={yv === 0 ? '#9E9B93' : '#E5E5E5'}
                  strokeWidth={0.75}
                  strokeDasharray={yv === 0 ? '2 2.5' : undefined}
                />
                <text
                  x={padL - 7}
                  y={yScale(yv) + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#525252"
                >
                  {yv.toFixed(1)}
                </text>
              </g>
            ))}

            {/* Open axes */}
            <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#1A1A1A" strokeWidth={0.9} />
            <line x1={padL} y1={padT + plotH} x2={width - padR} y2={padT + plotH} stroke="#1A1A1A" strokeWidth={0.9} />

            <path d={dxPath} fill="none" stroke="#1D4E89" strokeWidth={1.8} />
            <path d={dyPath} fill="none" stroke="#C4452B" strokeWidth={1.6} strokeDasharray="4.5 2.5" />

            {/* Direct end-of-line labels */}
            {lastFrame && (
              <>
                <text
                  x={xScale(lastFrame.biasV) + 6}
                  y={(labelsClose && dxEndY <= dyEndY ? dxEndY - 3 : dxEndY) + 3}
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill="#1D4E89"
                >
                  Δx
                </text>
                <text
                  x={xScale(lastFrame.biasV) + 6}
                  y={(labelsClose && dxEndY <= dyEndY ? dyEndY + 6 : dyEndY) + 3}
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill="#C4452B"
                >
                  Δy
                </text>
              </>
            )}

            {/* Markers */}
            {sortedFrames.map((f) => (
              <g key={f.biasV}>
                <circle
                  cx={xScale(f.biasV)}
                  cy={yScale(f.drift.cumDxNm)}
                  r={f.drift.interpolated ? 2.0 : 2.6}
                  fill={f.drift.interpolated ? '#FAF9F6' : '#1D4E89'}
                  stroke="#1D4E89"
                  strokeWidth={1.1}
                />
                <circle
                  cx={xScale(f.biasV)}
                  cy={yScale(f.drift.cumDyNm)}
                  r={f.drift.interpolated ? 2.0 : 2.4}
                  fill={f.drift.interpolated ? '#FAF9F6' : '#C4452B'}
                  stroke="#C4452B"
                  strokeWidth={1.1}
                />
              </g>
            ))}

            {/* Active bias cursor */}
            <line
              x1={xScale(activeFrame.biasV)}
              y1={padT}
              x2={xScale(activeFrame.biasV)}
              y2={padT + plotH}
              stroke="#1A1A1A"
              strokeWidth={0.9}
            />

            {xTicks.map((v, idx) => (
              <text
                key={idx}
                x={xScale(v)}
                y={padT + plotH + 15}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="IBM Plex Mono, monospace"
                fill="#525252"
              >
                {v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)} V
              </text>
            ))}
            <text
              x={13}
              y={padT + plotH / 2}
              textAnchor="middle"
              fontSize="10"
              fontFamily="IBM Plex Sans, sans-serif"
              fill="#525252"
              transform={`rotate(-90 13 ${padT + plotH / 2})`}
            >
              Drift (nm)
            </text>
          </svg>

          <figcaption className="fig-caption">
            <strong>Figure 1.</strong> Cumulative lateral piezo drift along x (solid cobalt) and y
            (dashed vermilion) across the bias sweep. Shaded ochre bands and open markers indicate
            low-contrast bandgap biases interpolated from neighboring anchored frames.
          </figcaption>

          {/* Scrubber */}
          <div className="mt-5 pt-4 border-t border-[#E5E5E5]">
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="reg-bias-slider" className="text-[#525252]">
                Inspect bias frame comparison
              </label>
              <span className="font-mono tabular-nums text-[#1E3A5F] font-medium">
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
              className="w-full"
            />
          </div>
        </figure>

        {/* Side-by-Side Raw Scan 1 vs Aligned Averaged Comparison */}
        <figure className="m-0">
          <h3 className="text-[13px] font-medium text-[#1A1A1A] mb-3">
            Visual Alignment Check · Raw Scan 1 vs. Registered Pair Average
          </h3>
          <div className="grid grid-cols-2 gap-6">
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
          <figcaption className="fig-caption">
            <strong>Figure 2.</strong> Comparison of unregistered Scan 1 (left) and drift-compensated,
            repeat-averaged output (right) at V_bias ={' '}
            {activeFrame.biasV >= 0 ? '+' : ''}{activeFrame.biasV.toFixed(2)} V.
          </figcaption>
        </figure>
      </div>

      {/* Registration Telemetry Booktabs Table */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div>
            <p className="kicker text-[10.5px]">Table 1</p>
            <h2 className="font-serif text-xl font-medium text-[#1A1A1A] mt-0.5">
              Per-Voltage Registration Log
            </h2>
          </div>
          <span className="text-xs font-mono text-[#525252]">
            {output.biasCount} bias points ·{' '}
            {output.sweepOrder === 'ascending' ? 'Reverse (−V → +V)' : 'Forward (+V → −V)'} · Click row to inspect
          </span>
        </div>
        <div className="max-h-72 overflow-y-auto">
          <table className="booktabs">
            <thead className="sticky top-0 bg-[#FAF9F6]">
              <tr>
                <th className="num">Bias (V)</th>
                <th className="num">Intra Δx (nm)</th>
                <th className="num">Intra Δy (nm)</th>
                <th className="num">Cum. Δx (nm)</th>
                <th className="num">Cum. Δy (nm)</th>
                <th className="num">Confidence</th>
                <th>Mode</th>
              </tr>
            </thead>
            <tbody>
              {output.frames.map((f, idx) => (
                <tr
                  key={f.biasV}
                  onClick={() => onChangeBiasIndex(idx)}
                  className={`cursor-pointer transition-colors ${
                    idx === biasIndex ? 'bg-[#EDF1F6]/80 font-medium' : 'hover:bg-[#F3F1EC]/60'
                  }`}
                >
                  <td className="num">
                    {f.biasV >= 0 ? '+' : ''}{f.biasV.toFixed(2)}
                  </td>
                  <td className="num text-[#525252]">{f.drift.intraDxNm.toFixed(2)}</td>
                  <td className="num text-[#525252]">{f.drift.intraDyNm.toFixed(2)}</td>
                  <td className="num">{f.drift.cumDxNm.toFixed(2)}</td>
                  <td className="num">{f.drift.cumDyNm.toFixed(2)}</td>
                  <td className="num text-[#525252]">{f.drift.interConfidence.toFixed(3)}</td>
                  <td>
                    {f.drift.registrationSource === 'topography' ? (
                      <span className="text-[#0F766E] font-medium">Topo-locked</span>
                    ) : f.drift.interpolated ? (
                      <span className="text-[#B4690E]">Interpolated gap</span>
                    ) : (
                      <span className="text-[#1D4E89] font-medium">Phase-locked</span>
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
