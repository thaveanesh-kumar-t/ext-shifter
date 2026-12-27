import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Minimize2, Search } from 'lucide-react';
import { CATEGORIES, SHIFTERS } from '../registry/shifters';
import { ShifterCategory } from '../types/shifter';

interface ShifterDirectoryProps {
  onLaunchShifter: (id: string) => void;
}

export const ShifterDirectory: React.FC<ShifterDirectoryProps> = ({ onLaunchShifter }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ShifterCategory | 'All'>('All');
  const [onlyBidirectional, setOnlyBidirectional] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHIFTERS.filter((s) => {
      if (category !== 'All' && s.category !== category) return false;
      if (onlyBidirectional && !s.reverseId) return false;
      if (!q) return true;
      return (
        s.from.toLowerCase().includes(q) ||
        s.to.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        `${s.from.toLowerCase()} to ${s.to.toLowerCase()}`.includes(q)
      );
    });
  }, [query, category, onlyBidirectional]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              All {SHIFTERS.length} File Shifters Directory
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Every converter below runs directly in your browser. Click any card to load it in the Workbench.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-mono font-semibold">
            Showing {filtered.length} / {SHIFTERS.length}
          </span>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search shifters (e.g. pdf to png, png to pdf, csv, mp3, docx)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyBidirectional}
              onChange={(e) => setOnlyBidirectional(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-indigo-500"
            />
            <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-400" />
            Bidirectional (Reversible) Only
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['All', ...CATEGORIES] as const).map((cat) => {
            const count =
              cat === 'All'
                ? SHIFTERS.length
                : SHIFTERS.filter((s) => s.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition border ${
                  category === cat
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid of all shifters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onLaunchShifter(s.id)}
            className="group text-left rounded-2xl border border-slate-800 bg-slate-900/60 hover:bg-slate-900 hover:border-indigo-500/50 p-4 transition flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-white">
                  <span className="px-2 py-0.5 rounded-lg bg-slate-800 text-indigo-300">
                    {s.from}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-400 transition" />
                  <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-500/20">
                    {s.to}
                  </span>
                </span>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-400">
                  {s.category}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{s.description}</p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
              <div className="flex items-center gap-2">
                {s.reverseId && (
                  <span className="inline-flex items-center gap-1 text-indigo-300">
                    <ArrowLeftRight className="w-3 h-3" />
                    Reversible
                  </span>
                )}
                {s.supportsCompression && (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Minimize2 className="w-3 h-3" />
                    MB→KB
                  </span>
                )}
              </div>
              <span className="text-indigo-400 font-medium group-hover:translate-x-0.5 transition">
                Open →
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
