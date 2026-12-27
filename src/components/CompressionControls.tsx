import React from 'react';
import { Gauge, Maximize2, Minimize2, Sparkles, Target } from 'lucide-react';
import { CompressionConfig, CompressionMode, CompressionPreset } from '../types/shifter';

interface CompressionControlsProps {
  config: CompressionConfig;
  onChange: (next: CompressionConfig) => void;
  showNoneOption?: boolean;
  showDimensionOption?: boolean;
}

const QUICK_TARGETS: Array<{ label: string; value: number; unit: 'KB' | 'MB' }> = [
  { label: '50 KB', value: 50, unit: 'KB' },
  { label: '100 KB', value: 100, unit: 'KB' },
  { label: '200 KB', value: 200, unit: 'KB' },
  { label: '500 KB', value: 500, unit: 'KB' },
  { label: '1 MB', value: 1, unit: 'MB' },
  { label: '2 MB', value: 2, unit: 'MB' },
];

export const CompressionControls: React.FC<CompressionControlsProps> = ({
  config,
  onChange,
  showNoneOption = true,
  showDimensionOption = true,
}) => {
  const setMode = (mode: CompressionMode) => onChange({ ...config, mode });
  const setPreset = (preset: CompressionPreset) =>
    onChange({
      ...config,
      mode: 'preset',
      preset,
      quality: preset === 'ultra' ? 0.45 : preset === 'balanced' ? 0.72 : 0.88,
    });

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
          <Minimize2 className="w-4 h-4 text-emerald-400" />
          <span>Compression &amp; Size Control (MB → KB)</span>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
          {showNoneOption && (
            <button
              type="button"
              onClick={() => setMode('none')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                config.mode === 'none'
                  ? 'bg-slate-700 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Original
            </button>
          )}
          <button
            type="button"
            onClick={() => setMode('target')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition ${
              config.mode === 'target'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            Target Size (KB/MB)
          </button>
          <button
            type="button"
            onClick={() => setMode('preset')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition ${
              config.mode === 'preset'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            Presets
          </button>
        </div>
      </div>

      {config.mode === 'target' && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-xl border border-slate-700 bg-slate-950 overflow-hidden focus-within:border-emerald-500">
              <span className="px-3 text-xs font-medium text-slate-400 border-r border-slate-800">
                Max Size
              </span>
              <input
                type="number"
                min={1}
                step={config.targetUnit === 'MB' ? 0.1 : 10}
                value={config.targetValue}
                onChange={(e) =>
                  onChange({
                    ...config,
                    targetValue: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-24 bg-transparent px-3 py-2 text-sm font-mono text-white focus:outline-none"
              />
              <select
                value={config.targetUnit}
                onChange={(e) =>
                  onChange({ ...config, targetUnit: e.target.value as 'KB' | 'MB' })
                }
                className="bg-slate-900 px-3 py-2 text-xs font-semibold text-emerald-400 border-l border-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="KB">KB</option>
                <option value="MB">MB</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_TARGETS.map((qt) => {
                const active =
                  config.targetValue === qt.value && config.targetUnit === qt.unit;
                return (
                  <button
                    key={qt.label}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        mode: 'target',
                        targetValue: qt.value,
                        targetUnit: qt.unit,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono transition border ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {qt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Binary-searches quality, bitrate, or DPI and auto-scales if needed to fit under{' '}
            <span className="font-mono text-emerald-300">
              {config.targetValue} {config.targetUnit}
            </span>
            .
          </p>
        </div>
      )}

      {config.mode === 'preset' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          {(
            [
              {
                id: 'light',
                title: 'Light Shrink',
                desc: 'High quality (~88%), subtle size drop',
              },
              {
                id: 'balanced',
                title: 'Balanced (Web)',
                desc: 'Crisp visuals (~72%), ~60–80% smaller',
              },
              {
                id: 'ultra',
                title: 'Ultra Compact',
                desc: 'Max MB → KB reduction (~45%)',
              },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`text-left p-3 rounded-xl border transition ${
                config.preset === p.id
                  ? 'bg-indigo-500/15 border-indigo-500/60 text-white'
                  : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold">{p.title}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{p.desc}</div>
            </button>
          ))}
        </div>
      )}

      {showDimensionOption && config.mode !== 'none' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
          <span className="flex items-center gap-1.5 text-slate-400">
            <Maximize2 className="w-3.5 h-3.5 text-slate-500" />
            Max Resolution Cap (Images / PDFs):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'Original', value: 0 },
              { label: '1920px', value: 1920 },
              { label: '1280px', value: 1280 },
              { label: '800px', value: 800 },
              { label: '512px', value: 512 },
            ].map((dim) => (
              <button
                key={dim.value}
                type="button"
                onClick={() => onChange({ ...config, maxDimension: dim.value })}
                className={`px-2.5 py-1 rounded-md font-mono transition ${
                  config.maxDimension === dim.value
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {dim.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
