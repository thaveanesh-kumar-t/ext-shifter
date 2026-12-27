import { SHIFTER_MAP } from '../registry/shifters';
import { CompressionConfig, ConversionResult } from '../types/shifter';
import { compressGenericArchive, convertArchiveFile } from './archiveEngine';
import { convertAudioFile } from './audioEngine';
import { convertDataFile, minifyTextPayload } from './dataEngine';
import { formatBytes, getBaseName, getExtension, getTargetBytes } from './formatters';
import { convertImageFile } from './imageEngine';
import { compressPdfToTarget, convertPdfOrDocFile } from './pdfDocEngine';

export async function runShifter(
  shifterId: string,
  files: File[],
  config: CompressionConfig
): Promise<ConversionResult> {
  const shifter = SHIFTER_MAP.get(shifterId);
  if (!shifter) throw new Error(`Unknown shifter: ${shifterId}`);
  if (!files.length) throw new Error('Please add at least one file.');

  const start = performance.now();
  const primary = files[0];
  const totalInputSize = files.reduce((sum, f) => sum + f.size, 0);
  const id = `${shifterId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (shifter.category === 'Image') {
    const res = await convertImageFile(primary, shifter.to, config);
    return {
      id,
      shifterId,
      sourceName: primary.name,
      blob: res.blob,
      filename: res.filename,
      mimeType: res.mimeType,
      originalSize: primary.size,
      outputSize: res.blob.size,
      notes: res.notes,
      previewUrl: res.previewUrl,
      durationMs: Math.round(performance.now() - start),
    };
  }

  if (shifter.category === 'PDF & Docs') {
    const res = await convertPdfOrDocFile(files, shifterId, config);
    return {
      id,
      shifterId,
      sourceName: files.length > 1 ? `${files.length} files (${primary.name}...)` : primary.name,
      blob: res.blob,
      filename: res.filename,
      mimeType: res.mimeType,
      originalSize: totalInputSize,
      outputSize: res.blob.size,
      notes: res.notes,
      previewUrl: res.previewUrl,
      extraFiles: res.extraFiles,
      durationMs: Math.round(performance.now() - start),
    };
  }

  if (shifter.category === 'Data & Code') {
    const res = await convertDataFile(primary, shifterId, config);
    return {
      id,
      shifterId,
      sourceName: primary.name,
      blob: res.blob,
      filename: res.filename,
      mimeType: res.mimeType,
      originalSize: primary.size,
      outputSize: res.blob.size,
      notes: res.notes,
      durationMs: Math.round(performance.now() - start),
    };
  }

  if (shifter.category === 'Audio') {
    const targetFmt = shifter.to === 'WAV' ? 'WAV' : 'MP3';
    const res = await convertAudioFile(primary, targetFmt, config);
    return {
      id,
      shifterId,
      sourceName: primary.name,
      blob: res.blob,
      filename: res.filename,
      mimeType: res.mimeType,
      originalSize: primary.size,
      outputSize: res.blob.size,
      notes: res.notes,
      previewUrl: res.previewUrl,
      durationMs: Math.round(performance.now() - start),
    };
  }

  // Archive & Utility
  const res = await convertArchiveFile(files, shifterId, config);
  return {
    id,
    shifterId,
    sourceName: files.length > 1 ? `${files.length} files` : primary.name,
    blob: res.blob,
    filename: res.filename,
    mimeType: res.mimeType,
    originalSize: totalInputSize,
    outputSize: res.blob.size,
    notes: res.notes,
    extraFiles: res.extraFiles,
    durationMs: Math.round(performance.now() - start),
  };
}

export type CompressorFormatChoice = 'auto' | 'keep' | 'webp' | 'jpg' | 'png' | 'zip' | 'gz';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'ico', 'gif', 'tif', 'tiff', 'avif', 'svg']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'webm']);
const TEXT_EXTS = new Set(['json', 'xml', 'html', 'htm', 'css', 'svg', 'csv', 'tsv', 'txt', 'md', 'yaml', 'yml', 'sql']);

export async function compressAnyFile(
  file: File,
  config: CompressionConfig,
  formatChoice: CompressorFormatChoice = 'auto'
): Promise<ConversionResult> {
  const start = performance.now();
  const ext = getExtension(file.name);
  const id = `compress-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const targetBytes = getTargetBytes(config);

  // Explicit archive wrapping
  if (formatChoice === 'zip' || formatChoice === 'gz') {
    const res = await compressGenericArchive(file, formatChoice);
    return {
      id,
      shifterId: `compress-${formatChoice}`,
      sourceName: file.name,
      blob: res.blob,
      filename: res.filename,
      mimeType: res.mimeType,
      originalSize: file.size,
      outputSize: res.blob.size,
      notes: res.notes,
      durationMs: Math.round(performance.now() - start),
    };
  }

  // Images
  if (IMAGE_EXTS.has(ext) || file.type.startsWith('image/')) {
    let targetFmt = 'JPG';
    if (formatChoice === 'webp') targetFmt = 'WEBP';
    else if (formatChoice === 'jpg') targetFmt = 'JPG';
    else if (formatChoice === 'png') targetFmt = 'PNG';
    else if (formatChoice === 'keep') {
      if (ext === 'png') targetFmt = 'PNG';
      else if (ext === 'webp') targetFmt = 'WEBP';
      else if (ext === 'gif') targetFmt = 'GIF';
      else targetFmt = 'JPG';
    } else {
      // 'auto': WebP gives best MB->KB compression while keeping alpha; JPG for photos
      targetFmt = ext === 'png' || ext === 'webp' || ext === 'svg' ? 'WEBP' : 'JPG';
    }

    const res = await convertImageFile(file, targetFmt, config);
    const outName = `${getBaseName(file.name)}-compressed.${targetFmt.toLowerCase()}`;
    return {
      id,
      shifterId: 'compress-image',
      sourceName: file.name,
      blob: res.blob,
      filename: outName,
      mimeType: res.mimeType,
      originalSize: file.size,
      outputSize: res.blob.size,
      notes: res.notes,
      previewUrl: res.previewUrl,
      durationMs: Math.round(performance.now() - start),
    };
  }

  // PDF
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const res = await compressPdfToTarget(file, config);
    return {
      id,
      shifterId: 'compress-pdf',
      sourceName: file.name,
      blob: res.blob,
      filename: res.filename,
      mimeType: res.mimeType,
      originalSize: file.size,
      outputSize: res.blob.size,
      notes: res.notes,
      durationMs: Math.round(performance.now() - start),
    };
  }

  // Audio
  if (AUDIO_EXTS.has(ext) || file.type.startsWith('audio/')) {
    const res = await convertAudioFile(file, 'MP3', config);
    return {
      id,
      shifterId: 'compress-audio',
      sourceName: file.name,
      blob: res.blob,
      filename: `${getBaseName(file.name)}-compressed.mp3`,
      mimeType: res.mimeType,
      originalSize: file.size,
      outputSize: res.blob.size,
      notes: res.notes,
      previewUrl: res.previewUrl,
      durationMs: Math.round(performance.now() - start),
    };
  }

  // Text / Code / Markup
  if (TEXT_EXTS.has(ext) || file.type.startsWith('text/')) {
    const rawText = await file.text();
    const { output, note } = minifyTextPayload(rawText, ext);
    const minBlob = new Blob([output], { type: file.type || 'text/plain' });

    if (targetBytes && minBlob.size > targetBytes && config.optimizeArchiveFallback !== false) {
      const gzRes = await compressGenericArchive(
        new File([minBlob], file.name, { type: minBlob.type }),
        'gz'
      );
      return {
        id,
        shifterId: 'compress-text-gz',
        sourceName: file.name,
        blob: gzRes.blob,
        filename: gzRes.filename,
        mimeType: gzRes.mimeType,
        originalSize: file.size,
        outputSize: gzRes.blob.size,
        notes: `${note} + GZIP (${formatBytes(minBlob.size)} → ${formatBytes(gzRes.blob.size)})`,
        durationMs: Math.round(performance.now() - start),
      };
    }

    return {
      id,
      shifterId: 'compress-text',
      sourceName: file.name,
      blob: minBlob,
      filename: `${getBaseName(file.name)}.min.${ext || 'txt'}`,
      mimeType: minBlob.type,
      originalSize: file.size,
      outputSize: minBlob.size,
      notes: note,
      durationMs: Math.round(performance.now() - start),
    };
  }

  // Universal fallback: max-level ZIP
  const zipRes = await compressGenericArchive(file, 'zip');
  return {
    id,
    shifterId: 'compress-zip',
    sourceName: file.name,
    blob: zipRes.blob,
    filename: zipRes.filename,
    mimeType: zipRes.mimeType,
    originalSize: file.size,
    outputSize: zipRes.blob.size,
    notes: `${zipRes.notes} (universal binary compression)`,
    durationMs: Math.round(performance.now() - start),
  };
}
