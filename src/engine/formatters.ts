import { CompressionConfig } from '../types/shifter';

export function formatBytes(bytes: number, decimals = 2): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const dm = Math.max(0, decimals);
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(i === 0 ? 0 : dm)} ${sizes[i]}`;
}

export function getTargetBytes(config: CompressionConfig): number | null {
  if (config.mode !== 'target') return null;
  const val = Number(config.targetValue);
  if (!Number.isFinite(val) || val <= 0) return null;
  return config.targetUnit === 'MB' ? Math.round(val * 1024 * 1024) : Math.round(val * 1024);
}

export function getPresetQuality(config: CompressionConfig): number {
  if (config.mode === 'none') return 0.94;
  if (config.mode === 'preset') {
    if (config.preset === 'ultra') return 0.45;
    if (config.preset === 'balanced') return 0.72;
    return 0.88;
  }
  return config.quality || 0.75;
}

export function replaceExtension(filename: string, newExt: string): string {
  const cleanExt = newExt.replace(/^\./, '').toLowerCase();
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return `${base}.${cleanExt}`;
}

export function getBaseName(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(0, dot) : filename;
}

export function getExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : '';
}

export function savingsPercent(originalSize: number, outputSize: number): number {
  if (originalSize <= 0) return 0;
  return ((originalSize - outputSize) / originalSize) * 100;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function toBlobPart(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer;
}
