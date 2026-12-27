import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Loader2,
  Minimize2,
  Music,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { CompressionConfig, ConversionResult } from '../types/shifter';
import { compressAnyFile, CompressorFormatChoice } from '../engine/converter';
import { formatBytes, savingsPercent } from '../engine/formatters';
import { CompressionControls } from './CompressionControls';
import { ResultCard } from './ResultCard';

interface CompressorStudioProps {
  onResultCreated: (result: ConversionResult) => void;
}

const FORMAT_OPTIONS: Array<{ id: CompressorFormatChoice; label: string; hint: string }> = [
  { id: 'auto', label: 'Smart Auto (Best MB → KB)', hint: 'Picks optimal codec per file' },
  { id: 'keep', label: 'Keep Original Format', hint: 'Compresses without changing extension' },
  { id: 'webp', label: 'Images → WebP', hint: 'Smallest image footprint' },
  { id: 'jpg', label: 'Images → JPG', hint: 'Universal photo compression' },
  { id: 'png', label: 'Images → Quantized PNG', hint: 'Palette-shrunk lossless PNG' },
  { id: 'zip', label: 'Any File → ZIP (Lv 9)', hint: 'Maximum DEFLATE archive' },
  { id: 'gz', label: 'Any File → GZIP (.gz)', hint: 'Stream compression' },
];

export const CompressorStudio: React.FC<CompressorStudioProps> = ({ onResultCreated }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [formatChoice, setFormatChoice] = useState<CompressorFormatChoice>('auto');
  const [isDragging, setIsDragging] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ConversionResult[]>([]);
  const [config, setConfig] = useState<CompressionConfig>({
    mode: 'target',
    preset: 'balanced',
    targetValue: 150,
    targetUnit: 'KB',
    quality: 0.72,
    maxDimension: 0,
    optimizeArchiveFallback: true,
  });

  const inputRef = useRef<HTMLInputElement | null>(null);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setFiles((prev) => [...prev, ...Array.from(incoming)]);
    setError(null);
  };

  const handleCompressAll = async () => {
    if (!files.length) {
      setError('Drop or select at least one file to compress.');
      return;
    }
    setIsRunning(true);
    setError(null);
    try {
      const batch: ConversionResult[] = [];
      for (const file of files) {
        const res = await compressAnyFile(file, config, formatChoice);
        batch.push(res);
        onResultCreated(res);
      }
      setResults((prev) => [...batch.reverse(), ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Compression failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const totalOrig = results.reduce((s, r) => s + r.originalSize, 0);
  const totalOut = results.reduce((s, r) => s + r.outputSize, 0);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-emerald-500/25 bg-slate-900/70 backdrop-blur-xl p-5 sm:p-7 shadow-2xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-2">
              <Minimize2 className="w-3.5 h-3.5" />
              MB → KB Universal Compressor
            </div>
            <h2 className="text-xl font-bold text-white">
              Shrink Any File Down to Your Exact KB or MB Target
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Supports Photos (PNG/JPG/WebP/BMP/TIFF), PDFs, Audio (MP3/WAV/OGG/M4A), Code/Data (JSON/HTML/CSV/SVG), and any binary via ZIP/GZIP.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
              Images (Binary-Search)
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <FileText className="w-3.5 h-3.5 text-indigo-400" />
              PDF (DPI + Stream)
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <Music className="w-3.5 h-3.5 text-amber-400" />
              Audio (Bitrate Target)
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
              <FileArchive className="w-3.5 h-3.5 text-violet-400" />
              Any File (ZIP / GZ)
            </div>
          </div>
        </div>

        {/* Target Size / Preset Controls */}
        <CompressionControls config={config} onChange={setConfig} showNoneOption={false} />

        {/* Output Format Strategy */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Compression Output Mode
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormatChoice(opt.id)}
                className={`text-left p-2.5 rounded-xl border transition ${
                  formatChoice === opt.id
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                <div className="text-[10px] text-slate-400 mt-1">{opt.hint}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition ${
            isDragging
              ? 'border-emerald-400 bg-emerald-500/10'
              : 'border-slate-700/80 bg-slate-950/50 hover:border-emerald-500/60 hover:bg-slate-950/80'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            onChange={(e) => addFiles(e.target.files)}
            className="hidden"
          />
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-3">
            <UploadCloud className="w-7 h-7 text-emerald-400" />
          </div>
          <p className="text-sm font-semibold text-white">
            Drop ANY files here to compress from MB to KB
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Upload multiple files at once — photos, PDFs, audio, spreadsheets, or documents.
          </p>
        </div>

        {/* File Queue */}
        {files.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                {files.length} file(s) ready • Total input:{' '}
                <strong className="text-slate-200 font-mono">
                  {formatBytes(files.reduce((s, f) => s + f.size, 0))}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setFiles([])}
                className="text-rose-400 hover:text-rose-300 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
              {files.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                >
                  <span className="truncate text-slate-200">{f.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-slate-400">{formatBytes(f.size)}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFiles((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleCompressAll}
            disabled={isRunning || files.length === 0}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-xl shadow-emerald-500/20 transition"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Compressing...
              </>
            ) : (
              <>
                <Minimize2 className="w-4 h-4" />
                Compress Now
                {config.mode === 'target' ? ` (≤ ${config.targetValue} ${config.targetUnit})` : ''}
              </>
            )}
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-300">
              Compressed Files ({results.length})
            </h3>
            <div className="text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
              Total Saved: {formatBytes(totalOrig)} → {formatBytes(totalOut)} (
              {savingsPercent(totalOrig, totalOut).toFixed(1)}%)
            </div>
          </div>
          <div className="space-y-3">
            {results.map((r) => (
              <ResultCard key={r.id} result={r} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
