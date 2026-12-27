import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileArchive,
  TrendingDown,
} from 'lucide-react';
import { ConversionResult } from '../types/shifter';
import { formatBytes, savingsPercent, triggerDownload } from '../engine/formatters';

interface ResultCardProps {
  result: ConversionResult;
}

export const ResultCard: React.FC<ResultCardProps> = ({ result }) => {
  const [expanded, setExpanded] = useState(false);
  const savedPct = savingsPercent(result.originalSize, result.outputSize);
  const isSmaller = result.outputSize < result.originalSize;
  const isImagePreview = result.previewUrl && result.mimeType.startsWith('image/');
  const isAudioPreview = result.previewUrl && result.mimeType.startsWith('audio/');

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 transition hover:border-slate-700">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          {isImagePreview ? (
            <img
              src={result.previewUrl}
              alt={result.filename}
              className="w-14 h-14 rounded-xl object-cover border border-slate-700 bg-slate-950 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold text-sm text-white truncate max-w-xs sm:max-w-md">
                {result.filename}
              </h4>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-slate-800 text-slate-300">
                <Clock className="w-3 h-3 text-slate-400" />
                {result.durationMs} ms
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
              <span className="font-mono text-slate-400">{formatBytes(result.originalSize)}</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-mono font-semibold text-white">
                {formatBytes(result.outputSize)}
              </span>

              {isSmaller ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[11px] font-semibold">
                  <TrendingDown className="w-3 h-3" />
                  -{savedPct.toFixed(1)}%
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono text-[11px]">
                  +{Math.abs(savedPct).toFixed(1)}%
                </span>
              )}
            </div>

            {result.notes && (
              <p className="text-xs text-slate-400 mt-1.5">{result.notes}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {result.extraFiles && result.extraFiles.length > 1 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-950 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600 transition"
            >
              <FileArchive className="w-3.5 h-3.5" />
              {result.extraFiles.length} Files
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerDownload(result.blob, result.filename)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-500/20 transition"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
        </div>
      </div>

      {isAudioPreview && (
        <div className="mt-3 pt-3 border-t border-slate-800">
          <audio controls src={result.previewUrl} className="w-full h-9" />
        </div>
      )}

      {expanded && result.extraFiles && result.extraFiles.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
          {result.extraFiles.map((ef, idx) => (
            <div
              key={`${ef.filename}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-200 truncate">{ef.filename}</div>
                <div className="text-[11px] font-mono text-slate-500">{formatBytes(ef.size)}</div>
              </div>
              <button
                type="button"
                onClick={() => triggerDownload(ef.blob, ef.filename)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 transition shrink-0"
                title={`Download ${ef.filename}`}
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
