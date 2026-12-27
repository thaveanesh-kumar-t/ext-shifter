import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  FilePlus2,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { CATEGORIES, SHIFTERS, SHIFTER_MAP } from '../registry/shifters';
import { CompressionConfig, ConversionResult, ShifterCategory } from '../types/shifter';
import { formatBytes } from '../engine/formatters';
import { runShifter } from '../engine/converter';
import { CompressionControls } from './CompressionControls';
import { ResultCard } from './ResultCard';

interface ShifterWorkbenchProps {
  selectedId: string;
  onSelectId: (id: string) => void;
  onResultCreated: (result: ConversionResult) => void;
}

const POPULAR_PAIRS = [
  'pdf-to-png',
  'png-to-pdf',
  'png-to-jpg',
  'jpg-to-png',
  'png-to-webp',
  'csv-to-json',
  'csv-to-xlsx',
  'mp3-to-wav',
  'md-to-html',
  'docx-to-pdf',
];

export const ShifterWorkbench: React.FC<ShifterWorkbenchProps> = ({
  selectedId,
  onSelectId,
  onResultCreated,
}) => {
  const shifter = SHIFTER_MAP.get(selectedId) ?? SHIFTERS[0];
  const [categoryFilter, setCategoryFilter] = useState<ShifterCategory | 'All'>('All');
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localResults, setLocalResults] = useState<ConversionResult[]>([]);
  const [compConfig, setCompConfig] = useState<CompressionConfig>({
    mode: 'none',
    preset: 'balanced',
    targetValue: 200,
    targetUnit: 'KB',
    quality: 0.78,
    maxDimension: 0,
  });

  const inputRef = useRef<HTMLInputElement | null>(null);

  const filteredShifters = useMemo(() => {
    if (categoryFilter === 'All') return SHIFTERS;
    return SHIFTERS.filter((s) => s.category === categoryFilter);
  }, [categoryFilter]);

  const uniqueFromFormats = useMemo(() => {
    const seen = new Set<string>();
    return filteredShifters
      .map((s) => s.from)
      .filter((f) => {
        if (seen.has(f)) return false;
        seen.add(f);
        return true;
      });
  }, [filteredShifters]);

  const availableTargetsForFrom = useMemo(() => {
    return SHIFTERS.filter((s) => s.from === shifter.from);
  }, [shifter.from]);

  const handleFromChange = (newFrom: string) => {
    const firstMatch = SHIFTERS.find((s) => s.from === newFrom);
    if (firstMatch) {
      onSelectId(firstMatch.id);
      setFiles([]);
      setError(null);
    }
  };

  const handleToChange = (newTo: string) => {
    const match = SHIFTERS.find((s) => s.from === shifter.from && s.to === newTo);
    if (match) {
      onSelectId(match.id);
      setError(null);
    }
  };

  const handleSwap = () => {
    if (!shifter.reverseId) return;
    onSelectId(shifter.reverseId);
    setFiles([]);
    setError(null);
  };

  const addFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const arr = Array.from(incoming);
    setFiles((prev) => (shifter.allowMultiple ? [...prev, ...arr] : arr));
    setError(null);
  };

  const handleShift = async () => {
    if (!files.length) {
      setError(`Drop or choose at least one ${shifter.fromLabel} file first.`);
      return;
    }
    setIsRunning(true);
    setError(null);
    try {
      // Multi-input shifters (images->PDF or files->ZIP) bundle all selected files into one run
      if (shifter.allowMultiple) {
        const res = await runShifter(shifter.id, files, compConfig);
        setLocalResults((prev) => [res, ...prev]);
        onResultCreated(res);
      } else {
        const created: ConversionResult[] = [];
        for (const f of files) {
          const res = await runShifter(shifter.id, [f], compConfig);
          created.push(res);
          onResultCreated(res);
        }
        setLocalResults((prev) => [...created.reverse(), ...prev]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed. Check file format.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Category & Popular Quick Launch */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 mr-1">
          Quick Shift:
        </span>
        {POPULAR_PAIRS.map((id) => {
          const item = SHIFTER_MAP.get(id);
          if (!item) return null;
          const active = item.id === shifter.id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelectId(id);
                setFiles([]);
                setError(null);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
                active
                  ? 'bg-indigo-600 border-indigo-400 text-white shadow-md shadow-indigo-500/20'
                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {item.from} → {item.to}
            </button>
          );
        })}
      </div>

      {/* Main Converter Card */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 backdrop-blur-xl p-5 sm:p-7 shadow-2xl space-y-6">
        {/* Category pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                  categoryFilter === cat
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-full">
            {SHIFTERS.length} Active Shifters
          </span>
        </div>

        {/* From -> To Selector Bar */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Source Format (From)
            </label>
            <select
              value={shifter.from}
              onChange={(e) => handleFromChange(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {uniqueFromFormats.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            disabled={!shifter.reverseId}
            title={
              shifter.reverseId
                ? `Reverse to ${shifter.to} → ${shifter.from}`
                : 'No direct reverse for this format'
            }
            className={`mx-auto p-3.5 rounded-2xl border transition ${
              shifter.reverseId
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25 hover:scale-105 cursor-pointer'
                : 'border-slate-800 bg-slate-950/50 text-slate-600 cursor-not-allowed'
            }`}
          >
            <ArrowLeftRight className="w-5 h-5" />
          </button>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Target Format (To)
            </label>
            <select
              value={shifter.to}
              onChange={(e) => handleToChange(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {availableTargetsForFrom.map((s) => (
                <option key={s.id} value={s.to}>
                  {s.to}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active shifter description banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm">
            <span className="font-mono font-bold text-indigo-300">
              {shifter.fromLabel} → {shifter.toLabel}
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-300 text-xs sm:text-sm">{shifter.description}</span>
          </div>
          {shifter.reverseId && (
            <button
              type="button"
              onClick={handleSwap}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Try Reverse ({shifter.to} → {shifter.from})
            </button>
          )}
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
          className={`relative rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition ${
            isDragging
              ? 'border-indigo-400 bg-indigo-500/10'
              : 'border-slate-700/80 bg-slate-950/50 hover:border-indigo-500/60 hover:bg-slate-950/80'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={shifter.accepts}
            multiple
            onChange={(e) => addFiles(e.target.files)}
            className="hidden"
          />
          <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mb-3">
            <UploadCloud className="w-7 h-7 text-indigo-400" />
          </div>
          <p className="text-sm font-semibold text-white">
            Drop your <span className="text-indigo-300">{shifter.fromLabel}</span> file(s) here, or click to browse
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {shifter.allowMultiple
              ? `Multi-file mode enabled: multiple ${shifter.fromLabel} files will be combined into one ${shifter.toLabel}.`
              : `Batch ready: drop multiple ${shifter.fromLabel} files to shift them all locally in your browser.`}
          </p>
        </div>

        {/* Selected Files Queue */}
        {files.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{files.length} file(s) queued</span>
              <button
                type="button"
                onClick={() => setFiles([])}
                className="text-rose-400 hover:text-rose-300 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear all
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
              {files.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FilePlus2 className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span className="text-xs font-medium text-slate-200 truncate">{f.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-slate-400">
                      {formatBytes(f.size)}
                    </span>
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

        {/* Optional Compression Controls */}
        {shifter.supportsCompression && (
          <CompressionControls config={compConfig} onChange={setCompConfig} />
        )}

        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Shift Action Button */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            100% client-side — your files never leave your device.
          </div>
          <button
            type="button"
            onClick={handleShift}
            disabled={isRunning || files.length === 0}
            className="inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-xl shadow-indigo-500/25 transition"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Shifting...
              </>
            ) : (
              <>
                <Zap className="w-4 h-4" />
                Shift {shifter.fromLabel}
                <ArrowRight className="w-4 h-4" />
                {shifter.toLabel}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Results List */}
      {localResults.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-300">
            Completed Shifts ({localResults.length})
          </h3>
          <div className="space-y-3">
            {localResults.map((res) => (
              <ResultCard key={res.id} result={res} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
