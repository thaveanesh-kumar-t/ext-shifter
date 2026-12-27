export type ShifterCategory =
  | 'Image'
  | 'PDF & Docs'
  | 'Data & Code'
  | 'Audio'
  | 'Archive & Utility';

export interface ShifterDefinition {
  id: string;
  from: string;
  to: string;
  fromLabel: string;
  toLabel: string;
  category: ShifterCategory;
  description: string;
  accepts: string;
  supportsCompression: boolean;
  allowMultiple?: boolean;
  reverseId?: string;
  popular?: boolean;
}

export type CompressionMode = 'none' | 'preset' | 'target';
export type CompressionPreset = 'light' | 'balanced' | 'ultra';

export interface CompressionConfig {
  mode: CompressionMode;
  preset: CompressionPreset;
  targetValue: number;
  targetUnit: 'KB' | 'MB';
  quality: number; // 0.1 - 1.0
  maxDimension: number; // 0 = original
  optimizeArchiveFallback?: boolean;
}

export interface ExtraOutputFile {
  filename: string;
  blob: Blob;
  mimeType: string;
  size: number;
  previewUrl?: string;
}

export interface ConversionResult {
  id: string;
  shifterId: string;
  sourceName: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  originalSize: number;
  outputSize: number;
  notes?: string;
  previewUrl?: string;
  extraFiles?: ExtraOutputFile[];
  durationMs: number;
}
