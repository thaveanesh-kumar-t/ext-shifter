import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Grid,
  Minimize2,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { SHIFTERS } from './registry/shifters';
import { ConversionResult } from './types/shifter';
import { formatBytes } from './engine/formatters';
import { ShifterWorkbench } from './components/ShifterWorkbench';
import { CompressorStudio } from './components/CompressorStudio';
import { ShifterDirectory } from './components/ShifterDirectory';

type ActiveTab = 'shifter' | 'compress' | 'directory';

export function App() {
  const [tab, setTab] = useState<ActiveTab>('shifter');
  const [selectedShifterId, setSelectedShifterId] = useState<string>('pdf-to-png');
  const [history, setHistory] = useState<ConversionResult[]>([]);

  const handleResultCreated = (res: ConversionResult) => {
    setHistory((prev) => [res, ...prev]);
  };

  const handleLaunchFromDirectory = (id: string) => {
    setSelectedShifterId(id);
    setTab('shifter');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalSavedBytes = history.reduce(
    (sum, r) => sum + Math.max(0, r.originalSize - r.outputSize),
    0
  );

  return (
    <div className="min-h-screen bg-slate-950 bg-grid-pattern text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <ArrowLeftRight className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight text-white flex items-center gap-2">
                ShiftForge
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {SHIFTERS.length} SHIFTERS
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Bidirectional File Converter &amp; MB-to-KB Compressor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {totalSavedBytes > 0 && (
              <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
                <Minimize2 className="w-3.5 h-3.5" />
                Saved {formatBytes(totalSavedBytes)}
              </div>
            )}
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Local Browser Engine
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Hero */}
        <section className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-300">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>
              {SHIFTERS.length}+ Reversible Shifters • Exact MB → KB Compression • Zero Uploads
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Shift Any File.{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400 bg-clip-text text-transparent">
              Compress MB to KB.
            </span>
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl mx-auto">
            Convert <strong className="text-slate-200">PDF ⇄ PNG</strong>,{' '}
            <strong className="text-slate-200">PNG ⇄ JPG/WebP</strong>,{' '}
            <strong className="text-slate-200">DOCX ⇄ PDF/MD</strong>,{' '}
            <strong className="text-slate-200">CSV ⇄ XLSX/JSON</strong>,{' '}
            <strong className="text-slate-200">MP3 ⇄ WAV</strong>, and shrink any file to an exact KB target — privately in your browser.
          </p>

          {/* Navigation Tabs */}
          <div className="inline-flex flex-wrap justify-center gap-2 p-1.5 rounded-2xl bg-slate-900/90 border border-slate-800 mt-2">
            <button
              type="button"
              onClick={() => setTab('shifter')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                tab === 'shifter'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-4 h-4" />
              File Shifter
            </button>
            <button
              type="button"
              onClick={() => setTab('compress')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                tab === 'compress'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/25'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Minimize2 className="w-4 h-4" />
              MB → KB Compressor
            </button>
            <button
              type="button"
              onClick={() => setTab('directory')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                tab === 'directory'
                  ? 'bg-slate-800 text-white border border-slate-700'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Grid className="w-4 h-4" />
              All Shifters ({SHIFTERS.length})
            </button>
          </div>
        </section>

        {/* Active Workspace */}
        {tab === 'shifter' && (
          <ShifterWorkbench
            selectedId={selectedShifterId}
            onSelectId={setSelectedShifterId}
            onResultCreated={handleResultCreated}
          />
        )}
        {tab === 'compress' && (
          <CompressorStudio onResultCreated={handleResultCreated} />
        )}
        {tab === 'directory' && (
          <ShifterDirectory onLaunchShifter={handleLaunchFromDirectory} />
        )}
      </main>

      <footer className="border-t border-slate-900 py-6 text-center text-xs text-slate-500">
        ShiftForge • {SHIFTERS.length} Bidirectional File Shifters &amp; MB-to-KB Compression Engine • Processed 100% locally
      </footer>
    </div>
  );
}

export default App;
