import React, { useEffect, useRef, useState } from 'react';
import type { ColormapName, DefectTrack } from '../pipeline/types';
import { getColormapCssGradient, getColormapLUT } from '../utils/colormaps';

interface CafmCanvasProps {
  data: Float32Array;
  size: number;
  fovNm: number;
  colormap: ColormapName;
  biasIndex: number;
  title: string;
  subtitle: string;
  defects: DefectTrack[];
  selectedDefectId: string | null;
  onSelectDefect?: (id: string) => void;
  showAnnuli: boolean;
  r1CoreNm: number;
  r2InnerNm: number;
  r3OuterNm: number;
  probeMode?: boolean;
  onAddManualProbe?: (xNm: number, yNm: number) => void;
  compact?: boolean;
  testId?: string;
}

function getAxisTicksNm(fovNm: number): number[] {
  if (fovNm <= 12) return [0, 2, 4, 6, 8, 10].filter((t) => t <= fovNm + 1e-6);
  if (fovNm <= 25) return [0, 5, 10, 15, 20, 25].filter((t) => t <= fovNm + 1e-6);
  if (fovNm <= 60) return [0, 10, 20, 30, 40, 50, 60].filter((t) => t <= fovNm + 1e-6);
  return [0, 20, 40, 60, 80].filter((t) => t <= fovNm + 1e-6);
}

export function CafmCanvas({
  data,
  size,
  fovNm,
  colormap,
  biasIndex,
  title,
  subtitle,
  defects,
  selectedDefectId,
  onSelectDefect,
  showAnnuli,
  r1CoreNm,
  r2InnerNm,
  r3OuterNm,
  probeMode = false,
  onAddManualProbe,
  compact = false,
  testId = 'cafm-canvas',
}: CafmCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ xNm: number; yNm: number; val: number } | null>(null);
  const ticksNm = getAxisTicksNm(fovNm);
  const svgUnit = fovNm / 85;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data || data.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const lut = getColormapLUT(colormap);
    const imgData = ctx.createImageData(size, size);
    const px = imgData.data;

    // Robust linear display contrast stretch for clear defect legibility
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = 0; i < data.length; i++) {
      if (data[i] < mn) mn = data[i];
      if (data[i] > mx) mx = data[i];
    }
    const span = mx - mn > 1e-5 ? mx - mn : 1;

    for (let i = 0; i < data.length; i++) {
      const norm = Math.max(0, Math.min(1, (data[i] - mn) / span));
      const cIdx = Math.round(norm * 255) * 3;
      const o = i * 4;
      px[o] = lut[cIdx];
      px[o + 1] = lut[cIdx + 1];
      px[o + 2] = lut[cIdx + 2];
      px[o + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);
  }, [data, size, colormap]);

  const getPointerCoords = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const xNm = relX * fovNm;
    const yNm = relY * fovNm;
    const ix = Math.min(size - 1, Math.floor(relX * size));
    const iy = Math.min(size - 1, Math.floor(relY * size));
    const val = data[iy * size + ix] ?? 0;
    return { xNm, yNm, val };
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const { xNm, yNm } = getPointerCoords(e);
    if (probeMode && onAddManualProbe) {
      onAddManualProbe(Number(xNm.toFixed(1)), Number(yNm.toFixed(1)));
      return;
    }
    // Check if click landed near an existing defect marker
    if (onSelectDefect && defects.length > 0) {
      let nearestId: string | null = null;
      let nearestDist = fovNm * 0.11;
      for (const d of defects) {
        const pt = d.track[biasIndex];
        const cx = pt ? pt.xNm : d.masterXNm;
        const cy = pt ? pt.yNm : d.masterYNm;
        const dist = Math.hypot(cx - xNm, cy - yNm);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestId = d.id;
        }
      }
      if (nearestId) onSelectDefect(nearestId);
    }
  };

  const toPct = (nm: number) => `${(nm / fovNm) * 100}%`;

  return (
    <div className="flex flex-col">
      {/* Header strip */}
      <div className="flex items-baseline justify-between gap-4 mb-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
          <p className="text-xs text-slate-500 font-mono tabular-nums truncate">{subtitle}</p>
        </div>
        {hoverInfo && (
          <div className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
            x {hoverInfo.xNm.toFixed(1)} · y {hoverInfo.yNm.toFixed(1)} nm · I {hoverInfo.val.toFixed(3)}
          </div>
        )}
      </div>

      {/* Calibrated spatial plot frame: top row aligns Y-axis + square canvas + colorbar exactly */}
      <div className="flex flex-col">
        <div className="flex items-stretch gap-2.5">
          {/* Y-axis ticks */}
          {!compact && (
            <div className="relative w-7 shrink-0 text-[11px] font-mono tabular-nums text-slate-500 select-none">
              {ticksNm.map((t) => (
                <span
                  key={t}
                  style={{ top: toPct(t) }}
                  className="absolute right-0 -translate-y-1/2"
                >
                  {t}
                </span>
              ))}
              <span className="absolute -left-3 top-1/2 -translate-y-1/2 -rotate-90 text-[10px] tracking-wide text-slate-400 whitespace-nowrap">
                y (nm)
              </span>
            </div>
          )}

          {/* Square plot area */}
          <div className="flex-1 min-w-0">
            <div
              data-testid={testId}
              onMouseMove={(e) => setHoverInfo(getPointerCoords(e))}
              onMouseLeave={() => setHoverInfo(null)}
              onClick={handleStageClick}
              className="relative w-full aspect-square bg-slate-950 border border-slate-300 overflow-hidden select-none cursor-crosshair"
            >
              <canvas
                ref={canvasRef}
                width={size}
                height={size}
                className="w-full h-full block [image-rendering:pixelated]"
              />

              {/* Vector overlay for tracked defects, concentric annuli (r1, r2, r3), and reliability cues */}
              <svg
                viewBox={`0 0 ${fovNm} ${fovNm}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {defects.map((defect) => {
                  const pt = defect.track[biasIndex];
                  const spec = defect.spectrum[biasIndex];
                  const cx = pt ? pt.xNm : defect.masterXNm;
                  const cy = pt ? pt.yNm : defect.masterYNm;
                  const isSelected = defect.id === selectedDefectId;
                  const reliable = spec ? spec.reliable : true;
                  const strokeColor = isSelected ? '#38bdf8' : '#ffffff';

                  const crossLen = 1.6 * svgUnit;
                  const badgeW = (defect.isManualProbe ? 9.5 : 7.4) * svgUnit;
                  const badgeH = 4.6 * svgUnit;
                  const padEdge = 0.8 * svgUnit;
                  const badgeX = Math.max(
                    padEdge,
                    Math.min(fovNm - badgeW - padEdge, cx + 2.2 * svgUnit)
                  );
                  const badgeY = Math.max(
                    padEdge,
                    Math.min(fovNm - badgeH - padEdge, cy - 5.2 * svgUnit)
                  );

                  return (
                    <g key={defect.id}>
                      {showAnnuli && (
                        <>
                          {/* Core aperture r1 */}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r1CoreNm}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={(isSelected ? 0.65 : 0.45) * svgUnit}
                            strokeDasharray={reliable ? undefined : `${1.4 * svgUnit} ${1.2 * svgUnit}`}
                            opacity={isSelected ? 0.95 : 0.7}
                          />
                          {/* Local background annulus r2..r3 for selected defect */}
                          {isSelected && (
                            <>
                              <circle
                                cx={cx}
                                cy={cy}
                                r={r2InnerNm}
                                fill="none"
                                stroke="#fbbf24"
                                strokeWidth={0.45 * svgUnit}
                                strokeDasharray={`${1.8 * svgUnit} ${1.2 * svgUnit}`}
                                opacity={0.85}
                              />
                              <circle
                                cx={cx}
                                cy={cy}
                                r={r3OuterNm}
                                fill="none"
                                stroke="#fbbf24"
                                strokeWidth={0.5 * svgUnit}
                                opacity={0.9}
                              />
                            </>
                          )}
                        </>
                      )}

                      {/* Center crosshair */}
                      <line
                        x1={cx - crossLen}
                        y1={cy}
                        x2={cx + crossLen}
                        y2={cy}
                        stroke={strokeColor}
                        strokeWidth={0.55 * svgUnit}
                      />
                      <line
                        x1={cx}
                        y1={cy - crossLen}
                        x2={cx}
                        y2={cy + crossLen}
                        stroke={strokeColor}
                        strokeWidth={0.55 * svgUnit}
                      />

                      {/* Clean readable coordinate tag with dark contrast scrim */}
                      <rect
                        x={badgeX}
                        y={badgeY}
                        width={badgeW}
                        height={badgeH}
                        rx={0.9 * svgUnit}
                        fill="rgba(15, 23, 42, 0.84)"
                      />
                      <text
                        x={badgeX + 1.2 * svgUnit}
                        y={badgeY + 3.3 * svgUnit}
                        fill={reliable ? '#f8fafc' : '#fcd34d'}
                        fontSize={3.1 * svgUnit}
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                      >
                        {defect.id}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Probe mode helper banner */}
              {probeMode && (
                <div className="absolute top-2 left-2 bg-slate-900/85 text-white text-[11px] font-medium px-2.5 py-1 rounded">
                  Click anywhere on scan to place custom annulus probe
                </div>
              )}
            </div>
          </div>

          {/* Calibrated vertical colorbar */}
          {!compact && (
            <div className="flex flex-col justify-between items-center w-8 shrink-0">
              <span className="text-[10px] font-mono tabular-nums text-slate-500">1.0</span>
              <div
                className="w-3 flex-1 my-1 border border-slate-300"
                style={{ background: getColormapCssGradient(colormap) }}
              />
              <span className="text-[10px] font-mono tabular-nums text-slate-500">0.0</span>
            </div>
          )}
        </div>

        {/* X-axis ticks + centered axis label aligned cleanly under square canvas */}
        {!compact && (
          <div className="flex items-start gap-2.5 mt-1.5 select-none">
            <div className="w-7 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="relative h-4 text-[11px] font-mono tabular-nums text-slate-500">
                {ticksNm.map((t) => (
                  <span
                    key={t}
                    style={{ left: toPct(t) }}
                    className="absolute -translate-x-1/2"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <div className="text-center text-[10.5px] text-slate-400 mt-0.5">
                x (nm)
              </div>
            </div>
            <div className="w-8 shrink-0" />
          </div>
        )}
      </div>
    </div>
  );
}
