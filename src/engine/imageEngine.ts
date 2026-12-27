import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import * as UTIF from 'utif';
import { CompressionConfig } from '../types/shifter';
import { formatBytes, getExtension, getPresetQuality, getTargetBytes, replaceExtension, toBlobPart } from './formatters';

export interface DecodedImage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

/**
 * Decode a 24-bit or 32-bit uncompressed BMP buffer into an HTMLCanvasElement.
 */
function decodeBmpToCanvas(buffer: ArrayBuffer): DecodedImage {
  const view = new DataView(buffer);
  if (view.getUint16(0, true) !== 0x4d42) {
    throw new Error('Invalid BMP header.');
  }
  const pixelOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const rawHeight = view.getInt32(22, true);
  const height = Math.abs(rawHeight);
  const topDown = rawHeight < 0;
  const bpp = view.getUint16(28, true);
  const compression = view.getUint32(30, true);

  if (compression !== 0 && compression !== 3) {
    throw new Error(`Unsupported BMP compression mode (${compression}).`);
  }
  if (bpp !== 24 && bpp !== 32) {
    throw new Error(`Only 24-bit and 32-bit BMPs are supported (found ${bpp}-bit).`);
  }

  const bytesPerPixel = bpp / 8;
  const rowStride = Math.floor((bpp * width + 31) / 32) * 4;
  const bytes = new Uint8Array(buffer);
  const rgba = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const srcY = topDown ? y : height - 1 - y;
    const rowStart = pixelOffset + srcY * rowStride;
    for (let x = 0; x < width; x++) {
      const p = rowStart + x * bytesPerPixel;
      const dst = (y * width + x) * 4;
      rgba[dst] = bytes[p + 2];
      rgba[dst + 1] = bytes[p + 1];
      rgba[dst + 2] = bytes[p];
      rgba[dst + 3] = bpp === 32 ? bytes[p + 3] : 255;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(rgba, width, height), 0, 0);
  return { canvas, width, height };
}

/**
 * Encode a canvas into an uncompressed 24-bit Windows BMP Blob.
 */
function encodeCanvasToBmp(canvas: HTMLCanvasElement): Blob {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d')!;
  const { data } = ctx.getImageData(0, 0, width, height);

  const rowStride = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowStride * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // BITMAPFILEHEADER
  view.setUint16(0, 0x4d42, true);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  for (let y = 0; y < height; y++) {
    const dstY = height - 1 - y;
    const rowStart = 54 + dstY * rowStride;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = rowStart + x * 3;
      const alpha = data[src + 3] / 255;
      // Composite transparent pixels over white
      out[dst] = Math.round(data[src + 2] * alpha + 255 * (1 - alpha));
      out[dst + 1] = Math.round(data[src + 1] * alpha + 255 * (1 - alpha));
      out[dst + 2] = Math.round(data[src] * alpha + 255 * (1 - alpha));
    }
  }

  return new Blob([buffer], { type: 'image/bmp' });
}

/**
 * Decode an .ico file by extracting its largest PNG or BMP entry.
 */
async function decodeIcoToCanvas(buffer: ArrayBuffer): Promise<DecodedImage> {
  const view = new DataView(buffer);
  const count = view.getUint16(4, true);
  if (count === 0) throw new Error('ICO file contains no images.');

  let bestIndex = 0;
  let bestArea = 0;
  for (let i = 0; i < count; i++) {
    const offset = 6 + i * 16;
    const w = view.getUint8(offset) || 256;
    const h = view.getUint8(offset + 1) || 256;
    if (w * h >= bestArea) {
      bestArea = w * h;
      bestIndex = i;
    }
  }

  const entryOffset = 6 + bestIndex * 16;
  const bytesInRes = view.getUint32(entryOffset + 8, true);
  const imageOffset = view.getUint32(entryOffset + 12, true);
  const slice = buffer.slice(imageOffset, imageOffset + bytesInRes);
  const sig = new Uint8Array(slice, 0, 4);

  // PNG signature inside ICO
  if (sig[0] === 0x89 && sig[1] === 0x50 && sig[2] === 0x4e && sig[3] === 0x47) {
    return decodeStandardBlobToCanvas(new Blob([slice], { type: 'image/png' }));
  }

  // Fallback DIB (BITMAPINFOHEADER) inside ICO
  const dibView = new DataView(slice);
  const headerSize = dibView.getUint32(0, true);
  const width = dibView.getInt32(4, true);
  const height = Math.abs(dibView.getInt32(8, true)) / 2;
  const bpp = dibView.getUint16(14, true);
  const pixels = new Uint8Array(slice, headerSize);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(width, height);

  if (bpp === 32) {
    for (let y = 0; y < height; y++) {
      const srcY = height - 1 - y;
      for (let x = 0; x < width; x++) {
        const s = (srcY * width + x) * 4;
        const d = (y * width + x) * 4;
        imgData.data[d] = pixels[s + 2];
        imgData.data[d + 1] = pixels[s + 1];
        imgData.data[d + 2] = pixels[s];
        imgData.data[d + 3] = pixels[s + 3];
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return { canvas, width, height };
  }

  throw new Error(`Unsupported ICO DIB bit depth (${bpp}-bit).`);
}

/**
 * Encode a canvas as a PNG-embedded Windows .ico file (max 256x256).
 */
async function encodeCanvasToIco(canvas: HTMLCanvasElement, size = 128): Promise<Blob> {
  const iconCanvas = scaleCanvas(canvas, size, size, true);
  const pngBlob = await canvasToBlob(iconCanvas, 'image/png', 0.92);
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const headerSize = 6 + 16;
  const out = new Uint8Array(headerSize + pngBytes.length);
  const view = new DataView(out.buffer);

  // ICONDIR
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, 1, true);

  // ICONDIRENTRY
  const dim = iconCanvas.width >= 256 ? 0 : iconCanvas.width;
  const dimH = iconCanvas.height >= 256 ? 0 : iconCanvas.height;
  out[6] = dim;
  out[7] = dimH;
  out[8] = 0;
  out[9] = 0;
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, headerSize, true);

  out.set(pngBytes, headerSize);
  return new Blob([out], { type: 'image/x-icon' });
}

function decodeTiffToCanvas(buffer: ArrayBuffer): DecodedImage {
  const ifds = UTIF.decode(buffer);
  if (!ifds.length) throw new Error('Invalid or empty TIFF file.');
  UTIF.decodeImage(buffer, ifds[0]);
  const rgba = UTIF.toRGBA8(ifds[0]);
  const width = ifds[0].width;
  const height = ifds[0].height;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  return { canvas, width, height };
}

function encodeCanvasToTiff(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, widthOr(canvas.width), widthOr(canvas.height));
  const tiffBuffer = UTIF.encodeImage(data, width, height);
  return new Blob([tiffBuffer], { type: 'image/tiff' });
}

function widthOr(n: number): number {
  return Math.max(1, n);
}

function encodeCanvasToGif(canvas: HTMLCanvasElement, maxColors = 256): Blob {
  const ctx = canvas.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const palette = quantize(data, maxColors);
  const index = applyPalette(data, palette);
  const gif = GIFEncoder();
  gif.writeFrame(index, width, height, { palette });
  gif.finish();
  return new Blob([toBlobPart(gif.bytes())], { type: 'image/gif' });
}

async function decodeStandardBlobToCanvas(blob: Blob, isSvg = false): Promise<DecodedImage> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image in browser.'));
      el.src = url;
    });
    const width = img.naturalWidth || (isSvg ? 1024 : 512);
    const height = img.naturalHeight || (isSvg ? 1024 : 512);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, width, height);
    return { canvas, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function decodeAnyImageToCanvas(file: File): Promise<DecodedImage> {
  const ext = getExtension(file.name);
  if (ext === 'bmp' || file.type === 'image/bmp') {
    return decodeBmpToCanvas(await file.arrayBuffer());
  }
  if (ext === 'ico' || file.type.includes('icon')) {
    return decodeIcoToCanvas(await file.arrayBuffer());
  }
  if (ext === 'tif' || ext === 'tiff' || file.type === 'image/tiff') {
    return decodeTiffToCanvas(await file.arrayBuffer());
  }
  const isSvg = ext === 'svg' || file.type === 'image/svg+xml';
  if (isSvg) {
    // Ensure SVG has explicit viewBox/width/height fallback so Image draws crisply
    let svgText = await file.text();
    if (!/width=/i.test(svgText) && /viewBox=/i.test(svgText)) {
      svgText = svgText.replace(/<svg/i, '<svg width="1200" height="1200"');
    }
    return decodeStandardBlobToCanvas(new Blob([svgText], { type: 'image/svg+xml' }), true);
  }
  return decodeStandardBlobToCanvas(file, false);
}

export function scaleCanvas(
  source: HTMLCanvasElement,
  maxWidth: number,
  maxHeight: number,
  containFit = false
): HTMLCanvasElement {
  let w = source.width;
  let h = source.height;
  if (maxWidth > 0 && maxHeight > 0) {
    const ratio = containFit
      ? Math.min(maxWidth / w, maxHeight / h)
      : Math.min(1, maxWidth / w, maxHeight / h);
    w = Math.max(1, Math.round(w * ratio));
    h = Math.max(1, Math.round(h * ratio));
  }
  if (w === source.width && h === source.height) return source;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return out;
}

export function flattenOnWhite(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);
  return out;
}

export function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error(`Browser could not encode ${mime}.`));
        else resolve(blob);
      },
      mime,
      quality
    );
  });
}

function quantizeCanvasForPng(canvas: HTMLCanvasElement, maxColors: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(canvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  const palette = quantize(imgData.data, maxColors);
  const indexed = applyPalette(imgData.data, palette);
  for (let i = 0; i < indexed.length; i++) {
    const color = palette[indexed[i]];
    const d = i * 4;
    imgData.data[d] = color[0];
    imgData.data[d + 1] = color[1];
    imgData.data[d + 2] = color[2];
    imgData.data[d + 3] = color.length > 3 ? color[3] : imgData.data[d + 3];
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export async function encodeCanvasWithCompression(
  sourceCanvas: HTMLCanvasElement,
  targetFormat: string,
  config: CompressionConfig
): Promise<{ blob: Blob; mimeType: string; notes: string }> {
  const fmt = targetFormat.toUpperCase();
  let working = sourceCanvas;

  if (config.maxDimension > 0) {
    working = scaleCanvas(working, config.maxDimension, config.maxDimension);
  }

  // Non-lossy / specialized encoders
  if (fmt === 'BMP') {
    return {
      blob: encodeCanvasToBmp(working),
      mimeType: 'image/bmp',
      notes: `${working.width}×${working.height} uncompressed 24-bit BMP`,
    };
  }
  if (fmt === 'TIFF') {
    return {
      blob: encodeCanvasToTiff(working),
      mimeType: 'image/tiff',
      notes: `${working.width}×${working.height} TIFF`,
    };
  }
  if (fmt === 'ICO') {
    const targetBytes = getTargetBytes(config);
    const dim = targetBytes && targetBytes < 15 * 1024 ? 48 : targetBytes && targetBytes < 40 * 1024 ? 64 : 128;
    return {
      blob: await encodeCanvasToIco(working, dim),
      mimeType: 'image/x-icon',
      notes: `${dim}×${dim} PNG-embedded .ico`,
    };
  }
  if (fmt === 'SVG') {
    const quality = getPresetQuality(config);
    const dataBlob = await canvasToBlob(working, config.mode === 'none' ? 'image/png' : 'image/webp', quality);
    const dataUrl = await blobToDataUrl(dataBlob);
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${working.width}" height="${working.height}" viewBox="0 0 ${working.width} ${working.height}">\n  <image width="${working.width}" height="${working.height}" href="${dataUrl}" />\n</svg>`;
    return {
      blob: new Blob([svg], { type: 'image/svg+xml' }),
      mimeType: 'image/svg+xml',
      notes: `Scalable SVG wrapper (${working.width}×${working.height})`,
    };
  }

  const targetBytes = getTargetBytes(config);

  if (fmt === 'GIF') {
    if (targetBytes) {
      let current = working;
      for (const colors of [256, 128, 64, 32]) {
        const b = encodeCanvasToGif(current, colors);
        if (b.size <= targetBytes) {
          return {
            blob: b,
            mimeType: 'image/gif',
            notes: `Target hit: ${colors} colors at ${current.width}×${current.height}`,
          };
        }
      }
      for (let step = 0; step < 5; step++) {
        current = scaleCanvas(current, Math.round(current.width * 0.75), Math.round(current.height * 0.75));
        const b = encodeCanvasToGif(current, 64);
        if (b.size <= targetBytes || step === 4) {
          return {
            blob: b,
            mimeType: 'image/gif',
            notes: `Resized to ${current.width}×${current.height} (64-color GIF)`,
          };
        }
      }
    }
    const colors = config.mode === 'preset' && config.preset === 'ultra' ? 64 : 256;
    return {
      blob: encodeCanvasToGif(working, colors),
      mimeType: 'image/gif',
      notes: `${working.width}×${working.height} (${colors}-color GIF)`,
    };
  }

  if (fmt === 'PNG') {
    if (config.mode === 'none') {
      return {
        blob: await canvasToBlob(working, 'image/png'),
        mimeType: 'image/png',
        notes: `${working.width}×${working.height} lossless PNG`,
      };
    }

    if (targetBytes) {
      const originalPng = await canvasToBlob(working, 'image/png');
      if (originalPng.size <= targetBytes) {
        return {
          blob: originalPng,
          mimeType: 'image/png',
          notes: `Already under target (${formatBytes(originalPng.size)})`,
        };
      }
      // Step 1: palette quantize PNG
      for (const colors of [256, 128, 64, 32, 16]) {
        const quantized = quantizeCanvasForPng(working, colors);
        const b = await canvasToBlob(quantized, 'image/png');
        if (b.size <= targetBytes) {
          return {
            blob: b,
            mimeType: 'image/png',
            notes: `Quantized to ${colors} colors (${working.width}×${working.height})`,
          };
        }
      }
      // Step 2: progressive downscale + quantize
      let current = working;
      let bestBlob = originalPng;
      for (let step = 0; step < 7; step++) {
        current = scaleCanvas(current, Math.round(current.width * 0.78), Math.round(current.height * 0.78));
        const q = quantizeCanvasForPng(current, 64);
        bestBlob = await canvasToBlob(q, 'image/png');
        if (bestBlob.size <= targetBytes) {
          return {
            blob: bestBlob,
            mimeType: 'image/png',
            notes: `Quantized + scaled to ${current.width}×${current.height}`,
          };
        }
      }
      return {
        blob: bestBlob,
        mimeType: 'image/png',
        notes: `Smallest PNG achieved at ${current.width}×${current.height}`,
      };
    }

    // Preset compression for PNG
    const colors = config.preset === 'ultra' ? 64 : config.preset === 'balanced' ? 128 : 256;
    const quantized = quantizeCanvasForPng(working, colors);
    return {
      blob: await canvasToBlob(quantized, 'image/png'),
      mimeType: 'image/png',
      notes: `${colors}-color optimized PNG (${working.width}×${working.height})`,
    };
  }

  // JPG or WebP (supports continuous lossy quality + binary search MB -> KB!)
  const mimeType = fmt === 'WEBP' ? 'image/webp' : 'image/jpeg';
  const prepared = fmt === 'JPG' ? flattenOnWhite(working) : working;

  if (!targetBytes) {
    const q = getPresetQuality(config);
    const blob = await canvasToBlob(prepared, mimeType, q);
    return {
      blob,
      mimeType,
      notes: `${working.width}×${working.height} at ${Math.round(q * 100)}% quality`,
    };
  }

  // Binary search quality at current dimensions, then scale down if still > targetBytes
  let current = prepared;
  let bestBlob: Blob | null = null;
  let bestNote = '';

  for (let scaleStep = 0; scaleStep < 7; scaleStep++) {
    let low = 0.06;
    let high = 0.96;
    let candidateAtScale: Blob | null = null;
    let chosenQ = 0.5;

    for (let iter = 0; iter < 8; iter++) {
      const mid = (low + high) / 2;
      const attempt = await canvasToBlob(current, mimeType, mid);
      if (attempt.size <= targetBytes) {
        candidateAtScale = attempt;
        chosenQ = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (candidateAtScale) {
      bestBlob = candidateAtScale;
      bestNote = `Hit target at ${current.width}×${current.height}, ${Math.round(chosenQ * 100)}% quality`;
      break;
    }

    // Even min quality exceeded target; shrink dimensions and retry
    bestBlob = await canvasToBlob(current, mimeType, 0.08);
    bestNote = `Scaled to ${current.width}×${current.height} at minimum quality`;
    if (current.width <= 48 || current.height <= 48) break;
    current = scaleCanvas(current, Math.round(current.width * 0.76), Math.round(current.height * 0.76));
  }

  return {
    blob: bestBlob!,
    mimeType,
    notes: bestNote,
  };
}

export async function convertImageFile(
  file: File,
  targetFormat: string,
  config: CompressionConfig
): Promise<{ blob: Blob; filename: string; mimeType: string; notes: string; previewUrl: string }> {
  const { canvas } = await decodeAnyImageToCanvas(file);
  const encoded = await encodeCanvasWithCompression(canvas, targetFormat, config);
  const ext = targetFormat.toLowerCase() === 'jpg' ? 'jpg' : targetFormat.toLowerCase();
  const filename = replaceExtension(file.name, ext);
  const previewUrl = URL.createObjectURL(encoded.blob);
  return {
    blob: encoded.blob,
    filename,
    mimeType: encoded.mimeType,
    notes: encoded.notes,
    previewUrl,
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode data URL.'));
    reader.readAsDataURL(blob);
  });
}
