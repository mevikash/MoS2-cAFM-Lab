import React, { useMemo, useState } from 'react';
import type { DefectTrack } from '../pipeline/types';

export type ChartQuantity = 'idiff' | 'raw_pair' | 'cnr' | 'didv' | 'norm_conductance';

interface SpectraChartProps {
  defects: DefectTrack[];
  activeDefectId?: string | null;
  quantity: ChartQuantity;
  activeBiasV: number;
  cnrThreshold: number;
  onSelectBiasV?: (biasV: number) => void;
  height?: number;
  viewWidth?: number;
  title: string;
  yAxisLabel: string;
  showUnreliableShading?: boolean;
  showInGapPeaks?: boolean;
}

export function SpectraChart({
  defects,
  activeDefectId,
  quantity,
  activeBiasV,
  cnrThreshold,
  onSelectBiasV,
  height = 240,
  viewWidth = 620,
  title,
  yAxisLabel,
  showUnreliableShading = true,
  showInGapPeaks = false,
}: SpectraChartProps) {
  const [hoverBiasV, setHoverBiasV] = useState<number | null>(null);

  const width = viewWidth;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const primaryDefect = useMemo(
    () => defects.find((d) => d.id === activeDefectId) ?? defects[0] ?? null,
    [defects, activeDefectId]
  );

  // Sort voltage points ascending (-2.0 V -> +2.0 V) for standard physics spectroscopy display
  const sortedSeries = useMemo(() => {
    return defects.map((d) => ({
      defect: d,
      pts: [...d.spectrum].sort((a, b) => a.biasV - b.biasV),
    }));
  }, [defects]);

  const { minV, maxV, minY, maxY } = useMemo(() => {
    let vMin = -2.0;
    let vMax = 2.0;
    let yMin = Infinity;
    let yMax = -Infinity;

    for (const s of sortedSeries) {
      for (const p of s.pts) {
        if (p.biasV < vMin) vMin = p.biasV;
        if (p.biasV > vMax) vMax = p.biasV;
        if (quantity === 'idiff') {
          yMin = Math.min(yMin, p.iDiff, p.iDiffSmooth);
          yMax = Math.max(yMax, p.iDiff, p.iDiffSmooth);
        } else if (quantity === 'raw_pair') {
          yMin = Math.min(yMin, p.iDefect, p.iBg);
          yMax = Math.max(yMax, p.iDefect, p.iBg);
        } else if (quantity === 'cnr') {
          yMin = 0;
          yMax = Math.max(yMax, p.cnr, cnrThreshold + 1.0);
        } else if (quantity === 'didv') {
          yMin = Math.min(yMin, p.dIdV);
          yMax = Math.max(yMax, p.dIdV);
        } else if (quantity === 'norm_conductance') {
          yMin = Math.min(yMin, p.normConductance);
          yMax = Math.max(yMax, p.normConductance);
        }
      }
    }

    if (!isFinite(yMin) || !isFinite(yMax) || Math.abs(yMax - yMin) < 1e-4) {
      yMin = -0.5;
      yMax = 0.5;
    }
    const pad = (yMax - yMin) * 0.12;
    return {
      minV: vMin,
      maxV: vMax,
      minY: quantity === 'cnr' ? 0 : yMin - pad,
      maxY: yMax + pad,
    };
  }, [sortedSeries, quantity, cnrThreshold]);

  const xScale = (v: number) => padL + ((v - minV) / (maxV - minV || 1)) * plotW;
  const yScale = (y: number) => padT + plotH - ((y - minY) / (maxY - minY || 1)) * plotH;

  const xTicks = [-2.0, -1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5, 2.0];
  const yTicks = useMemo(() => {
    const count = 4;
    const arr: number[] = [];
    for (let i = 0; i <= count; i++) {
      arr.push(minY + (i / count) * (maxY - minY));
    }
    return arr;
  }, [minY, maxY]);

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!primaryDefect) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padL || relX > width - padR) {
      setHoverBiasV(null);
      return;
    }
    const rawV = minV + ((relX - padL) / plotW) * (maxV - minV);
    // Snap to closest discrete bias voltage
    let closest = primaryDefect.spectrum[0].biasV;
    let bestD = Infinity;
    for (const pt of primaryDefect.spectrum) {
      const d = Math.abs(pt.biasV - rawV);
      if (d < bestD) {
        bestD = d;
        closest = pt.biasV;
      }
    }
    setHoverBiasV(closest);
  };

  const handleSvgClick = () => {
    if (hoverBiasV !== null && onSelectBiasV) {
      onSelectBiasV(hoverBiasV);
    }
  };

  const inspectBiasV = hoverBiasV ?? activeBiasV;
  const inspectPoint = primaryDefect?.spectrum.find(
    (p) => Math.abs(p.biasV - inspectBiasV) < 1e-4
  );

  const getVal = (p: DefectTrack['spectrum'][number]) => {
    if (quantity === 'idiff') return p.iDiffSmooth;
    if (quantity === 'raw_pair') return p.iDefect;
    if (quantity === 'cnr') return p.cnr;
    if (quantity === 'didv') return p.dIdV;
    return p.normConductance;
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {inspectPoint && primaryDefect && (
          <div className="text-xs font-mono tabular-nums text-slate-600 flex items-center gap-2">
            <span>V = {inspectPoint.biasV >= 0 ? '+' : ''}{inspectPoint.biasV.toFixed(2)} V</span>
            <span aria-hidden="true">·</span>
            <span>
              {quantity === 'idiff' && `I_diff ${inspectPoint.iDiff.toFixed(3)}`}
              {quantity === 'raw_pair' && `I_def ${inspectPoint.iDefect.toFixed(3)} / I_bg ${inspectPoint.iBg.toFixed(3)}`}
              {quantity === 'cnr' && `CNR ${inspectPoint.cnr.toFixed(2)}`}
              {quantity === 'didv' && `dI/dV ${inspectPoint.dIdV.toFixed(3)}`}
              {quantity === 'norm_conductance' && `(dI/dV)/(I/V) ${inspectPoint.normConductance.toFixed(3)}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className={inspectPoint.reliable ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {inspectPoint.reliable ? '● Reliable' : '▲ Low CNR'}
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto bg-white border border-slate-200 select-none cursor-crosshair"
        onMouseMove={handleSvgMouseMove}
        onMouseLeave={() => setHoverBiasV(null)}
        onClick={handleSvgClick}
        role="img"
        aria-label={title}
      >
        {/* Shaded unreliable (low-CNR) bias intervals for primary defect */}
        {showUnreliableShading &&
          primaryDefect &&
          primaryDefect.unreliableRanges.map((r, idx) => {
            const x1 = xScale(Math.max(minV, r.startV - 0.05));
            const x2 = xScale(Math.min(maxV, r.endV + 0.05));
            return (
              <rect
                key={idx}
                x={x1}
                y={padT}
                width={Math.max(2, x2 - x1)}
                height={plotH}
                fill="#fef3c7"
                opacity={0.65}
              />
            );
          })}

        {/* Horizontal gridlines & Y ticks */}
        {yTicks.map((yt, idx) => {
          const y = yScale(yt);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text
                x={padL - 7}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fill="#64748b"
              >
                {yt.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* Zero reference line */}
        {minY < 0 && maxY > 0 && (
          <line
            x1={padL}
            y1={yScale(0)}
            x2={width - padR}
            y2={yScale(0)}
            stroke="#94a3b8"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        )}

        {/* Vertical 0 V line */}
        <line
          x1={xScale(0)}
          y1={padT}
          x2={xScale(0)}
          y2={padT + plotH}
          stroke="#cbd5e1"
          strokeWidth={1}
          strokeDasharray="2 3"
        />

        {/* CNR threshold line */}
        {quantity === 'cnr' && (
          <g>
            <line
              x1={padL}
              y1={yScale(cnrThreshold)}
              x2={width - padR}
              y2={yScale(cnrThreshold)}
              stroke="#d97706"
              strokeWidth={1.4}
              strokeDasharray="5 4"
            />
            <text
              x={width - padR - 4}
              y={yScale(cnrThreshold) - 4}
              textAnchor="end"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
              fill="#b45309"
              fontWeight="600"
            >
              CNR = {cnrThreshold.toFixed(1)}
            </text>
          </g>
        )}

        {/* Data series */}
        {quantity === 'raw_pair' && primaryDefect ? (
          (() => {
            const pts = [...primaryDefect.spectrum].sort((a, b) => a.biasV - b.biasV);
            const pathDef = pts
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.biasV)} ${yScale(p.iDefect)}`)
              .join(' ');
            const pathBg = pts
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.biasV)} ${yScale(p.iBg)}`)
              .join(' ');
            return (
              <g>
                <path d={pathBg} fill="none" stroke="#64748b" strokeWidth={1.6} strokeDasharray="4 3" />
                <path d={pathDef} fill="none" stroke={primaryDefect.color} strokeWidth={2.1} />
              </g>
            );
          })()
        ) : quantity === 'cnr' && primaryDefect ? (
          (() => {
            const pts = [...primaryDefect.spectrum].sort((a, b) => a.biasV - b.biasV);
            const barW = Math.max(4, (plotW / Math.max(1, pts.length)) * 0.68);
            return (
              <g>
                {pts.map((p) => {
                  const x = xScale(p.biasV) - barW / 2;
                  const y = yScale(p.cnr);
                  const h = Math.max(1, yScale(0) - y);
                  return (
                    <rect
                      key={p.biasV}
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      fill={p.reliable ? '#2563eb' : '#f59e0b'}
                      opacity={p.reliable ? 0.85 : 0.65}
                    />
                  );
                })}
              </g>
            );
          })()
        ) : (
          sortedSeries.map(({ defect, pts }) => {
            const isPrimary = !activeDefectId || defect.id === activeDefectId;
            const dPath = pts
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.biasV)} ${yScale(getVal(p))}`)
              .join(' ');
            return (
              <g key={defect.id} opacity={isPrimary ? 1 : 0.35}>
                <path
                  d={dPath}
                  fill="none"
                  stroke={defect.color}
                  strokeWidth={isPrimary ? 2.1 : 1.4}
                />
                {quantity === 'idiff' &&
                  isPrimary &&
                  pts.map((p) => (
                    <circle
                      key={p.biasV}
                      cx={xScale(p.biasV)}
                      cy={yScale(p.iDiff)}
                      r={p.reliable ? 2.5 : 1.8}
                      fill={p.reliable ? defect.color : '#ffffff'}
                      stroke={p.reliable ? defect.color : '#d97706'}
                      strokeWidth={1.1}
                    />
                  ))}
              </g>
            );
          })
        )}

        {/* In-gap state peak annotations */}
        {showInGapPeaks &&
          primaryDefect &&
          primaryDefect.inGapPeaks.map((pk, idx) => {
            const pt = primaryDefect.spectrum.find((s) => Math.abs(s.biasV - pk.biasV) < 1e-4);
            if (!pt) return null;
            const px = xScale(pk.biasV);
            const py = yScale(quantity === 'didv' ? pt.dIdV : pt.normConductance);
            return (
              <g key={idx}>
                <circle cx={px} cy={py} r={4.5} fill="none" stroke="#dc2626" strokeWidth={1.6} />
                <text
                  x={px}
                  y={py - 8}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#b91c1c"
                  fontWeight="600"
                >
                  {pk.biasV >= 0 ? '+' : ''}{pk.biasV.toFixed(1)}V
                </text>
              </g>
            );
          })}

        {/* Active scrubbed bias hairline */}
        <line
          x1={xScale(activeBiasV)}
          y1={padT}
          x2={xScale(activeBiasV)}
          y2={padT + plotH}
          stroke="#0f172a"
          strokeWidth={1.2}
        />

        {/* Hover preview hairline */}
        {hoverBiasV !== null && Math.abs(hoverBiasV - activeBiasV) > 1e-4 && (
          <line
            x1={xScale(hoverBiasV)}
            y1={padT}
            x2={xScale(hoverBiasV)}
            y2={padT + plotH}
            stroke="#2563eb"
            strokeWidth={1}
            strokeDasharray="2 2"
          />
        )}

        {/* X ticks & label */}
        {xTicks.map((xt) => (
          <g key={xt}>
            <line
              x1={xScale(xt)}
              y1={padT + plotH}
              x2={xScale(xt)}
              y2={padT + plotH + 4}
              stroke="#94a3b8"
              strokeWidth={1}
            />
            <text
              x={xScale(xt)}
              y={padT + plotH + 16}
              textAnchor="middle"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
              fill="#64748b"
            >
              {xt > 0 ? `+${xt.toFixed(1)}` : xt.toFixed(1)}
            </text>
          </g>
        ))}

        <text
          x={padL + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          fontSize="10.5"
          fontFamily="DM Sans, sans-serif"
          fill="#475569"
        >
          Sample Bias V (V)
        </text>
        <text
          x={13}
          y={padT + plotH / 2}
          textAnchor="middle"
          fontSize="10.5"
          fontFamily="DM Sans, sans-serif"
          fill="#475569"
          transform={`rotate(-90 13 ${padT + plotH / 2})`}
        >
          {yAxisLabel}
        </text>
      </svg>

      {/* Quiet inline legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          {quantity === 'raw_pair' && primaryDefect ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: primaryDefect.color }} />
                Core I_defect ({primaryDefect.id})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 inline-block border-t border-dashed border-slate-500" />
                Local Annulus I_bg
              </span>
            </>
          ) : (
            defects.map((d) => (
              <span key={d.id} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 inline-block rounded-xs" style={{ backgroundColor: d.color }} />
                <span className={d.id === activeDefectId ? 'font-semibold text-slate-800' : ''}>
                  {d.id}
                </span>
              </span>
            ))
          )}
        </div>
        {showUnreliableShading && (
          <span className="inline-flex items-center gap-1.5 text-amber-800">
            <span className="w-2.5 h-2.5 inline-block bg-amber-200 border border-amber-300" />
            Shaded: Low CNR (&lt; {cnrThreshold.toFixed(1)})
          </span>
        )}
      </div>
    </div>
  );
}
