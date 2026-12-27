import JSZip from 'jszip';
import pako from 'pako';
import { CompressionConfig, ExtraOutputFile } from '../types/shifter';
import { formatBytes, getBaseName, getExtension, replaceExtension, toBlobPart } from './formatters';

export async function convertArchiveFile(
  files: File[],
  shifterId: string,
  config: CompressionConfig
): Promise<{
  blob: Blob;
  filename: string;
  mimeType: string;
  notes: string;
  extraFiles?: ExtraOutputFile[];
}> {
  const primary = files[0];
  const level =
    config.mode === 'preset' && config.preset === 'ultra'
      ? 9
      : config.mode === 'preset' && config.preset === 'light'
      ? 3
      : 9;

  switch (shifterId) {
    case 'files-to-zip': {
      const zip = new JSZip();
      for (const f of files) {
        zip.file(f.name, await f.arrayBuffer());
      }
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level },
      });
      const outName = files.length === 1 ? `${getBaseName(primary.name)}.zip` : `shifted-bundle-${files.length}-files.zip`;
      return {
        blob,
        filename: outName,
        mimeType: 'application/zip',
        notes: `${files.length} file(s) compressed at DEFLATE level ${level}`,
      };
    }

    case 'zip-to-files': {
      const zip = await JSZip.loadAsync(await primary.arrayBuffer());
      const entries = Object.values(zip.files).filter((entry) => !entry.dir);
      if (!entries.length) throw new Error('ZIP archive contains no files.');
      const extraFiles: ExtraOutputFile[] = [];
      for (const entry of entries) {
        const blob = await entry.async('blob');
        const cleanName = entry.name.split('/').pop() || entry.name;
        extraFiles.push({
          filename: cleanName,
          blob,
          mimeType: blob.type || 'application/octet-stream',
          size: blob.size,
        });
      }
      return {
        blob: extraFiles[0].blob,
        filename: extraFiles[0].filename,
        mimeType: extraFiles[0].mimeType,
        notes: `Extracted ${extraFiles.length} file(s) from ZIP`,
        extraFiles,
      };
    }

    case 'file-to-gz': {
      const raw = new Uint8Array(await primary.arrayBuffer());
      const gz = pako.gzip(raw, { level: level as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 });
      return {
        blob: new Blob([toBlobPart(gz)], { type: 'application/gzip' }),
        filename: `${primary.name}.gz`,
        mimeType: 'application/gzip',
        notes: `GZIP level ${level} (${formatBytes(raw.length)} → ${formatBytes(gz.length)})`,
      };
    }

    case 'gz-to-file': {
      const gzBytes = new Uint8Array(await primary.arrayBuffer());
      const restored = pako.ungzip(gzBytes);
      const outName = primary.name.toLowerCase().endsWith('.gz')
        ? primary.name.slice(0, -3)
        : replaceExtension(primary.name, 'bin');
      return {
        blob: new Blob([toBlobPart(restored)], { type: 'application/octet-stream' }),
        filename: outName,
        mimeType: 'application/octet-stream',
        notes: `Decompressed GZIP (${formatBytes(gzBytes.length)} → ${formatBytes(restored.length)})`,
      };
    }

    case 'file-to-base64': {
      const bytes = new Uint8Array(await primary.arrayBuffer());
      const mime = primary.type || 'application/octet-stream';
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const b64 = btoa(binary);
      const payload = `data:${mime};base64,${b64}`;
      return {
        blob: new Blob([payload], { type: 'text/plain' }),
        filename: `${primary.name}.b64.txt`,
        mimeType: 'text/plain',
        notes: `Encoded ${formatBytes(bytes.length)} as Base64 data URI`,
      };
    }

    case 'base64-to-file': {
      const text = (await primary.text()).trim();
      let mime = 'application/octet-stream';
      let b64 = text;
      const match = text.match(/^data:([^;]+);base64,([\s\S]+)$/);
      if (match) {
        mime = match[1];
        b64 = match[2];
      }
      b64 = b64.replace(/\s+/g, '');
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const extFromMime = mime.split('/')[1]?.split('+')[0] || getExtension(primary.name) || 'bin';
      const cleanBase = primary.name.replace(/\.b64\.txt$/i, '').replace(/\.txt$/i, '');
      const filename = cleanBase.includes('.') ? cleanBase : `${cleanBase}.${extFromMime}`;
      return {
        blob: new Blob([bytes], { type: mime }),
        filename,
        mimeType: mime,
        notes: `Decoded Base64 back to ${mime}`,
      };
    }

    default:
      throw new Error(`Unsupported archive conversion: ${shifterId}`);
  }
}

export async function compressGenericArchive(
  file: File,
  format: 'zip' | 'gz' = 'zip'
): Promise<{ blob: Blob; filename: string; mimeType: string; notes: string }> {
  if (format === 'gz') {
    const raw = new Uint8Array(await file.arrayBuffer());
    const gz = pako.gzip(raw, { level: 9 });
    return {
      blob: new Blob([toBlobPart(gz)], { type: 'application/gzip' }),
      filename: `${file.name}.gz`,
      mimeType: 'application/gzip',
      notes: 'Max-level GZIP compression (level 9)',
    };
  }
  const zip = new JSZip();
  zip.file(file.name, await file.arrayBuffer());
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  return {
    blob,
    filename: `${getBaseName(file.name)}.zip`,
    mimeType: 'application/zip',
    notes: 'Max-level ZIP DEFLATE compression (level 9)',
  };
}
