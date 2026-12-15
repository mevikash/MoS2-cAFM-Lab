import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode } from 'lucide-react';
import type { PipelineOutput, PipelineParams } from '../pipeline/types';
import {
  buildDriftCsv,
  buildSpectroscopyCsv,
  generatePythonRepoFiles,
  triggerFileDownload,
} from '../utils/export';

interface PythonRepoViewProps {
  output: PipelineOutput;
  params: PipelineParams;
}

export function PythonRepoView({ output, params }: PythonRepoViewProps) {
  const files = useMemo(() => generatePythonRepoFiles(params), [params]);
  const [selectedPath, setSelectedPath] = useState<string>(files[2]?.path ?? files[0].path);
  const [copied, setCopied] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const handleDownloadJsonSummary = () => {
    const summary = {
      dataset: 'MoS2 bias-dependent cAFM (82 frames, +2.00 V to -2.00 V)',
      fovNm: output.fovNm,
      params,
      pcaVarianceExplained: output.pcaVarianceExplained,
      clusters: output.clusters,
      defects: output.defects.map((d) => ({
        id: d.id,
        label: d.label,
        masterXNm: d.masterXNm,
        masterYNm: d.masterYNm,
        estimatedRadiusNm: d.estimatedRadiusNm,
        clusterLabel: d.clusterLabel,
        reliableCount: d.reliableCount,
        maxCnr: d.maxCnr,
        contrastInversion: d.contrastInversion,
        unreliableRanges: d.unreliableRanges,
        inGapPeaks: d.inGapPeaks,
        spectrum: d.spectrum,
      })),
    };
    triggerFileDownload(
      'mos2_cafm_results.json',
      JSON.stringify(summary, null, 2),
      'application/json'
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Reproducible Python Pipeline & Results Export
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Ready-to-run modular Python implementation tailored to your MoS2_XXXX__pos/negXpXXXV.png schema and synced to your current tuned parameters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerFileDownload('mos2_defect_spectra.csv', buildSpectroscopyCsv(output), 'text/csv')
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Spectra CSV
          </button>
          <button
            type="button"
            onClick={() =>
              triggerFileDownload('mos2_drift_trajectory.csv', buildDriftCsv(output), 'text/csv')
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Drift CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadJsonSummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Full JSON Results
          </button>
        </div>
      </div>

      {/* Repository Layout + Code Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6 items-start">
        <aside className="bg-white border border-slate-200 divide-y divide-slate-200">
          <div className="px-4 py-2.5 bg-slate-50">
            <h2 className="text-xs font-semibold text-slate-800">mos2-cafm-defect-tracker/</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {files.map((f) => {
              const isSel = f.path === activeFile.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900">
                    <FileCode className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{f.path}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{f.summary}</p>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="bg-white border border-slate-200 min-w-0">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-semibold text-slate-900">
                {activeFile.path}
              </span>
              <span className="text-xs text-slate-500 ml-2">· {activeFile.summary}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy File'}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    activeFile.path.split('/').pop() || 'script.py',
                    activeFile.content,
                    'text/plain'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          <pre className="p-4 text-xs font-mono leading-relaxed text-slate-800 overflow-x-auto max-h-[600px] overflow-y-auto bg-slate-50/40">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
