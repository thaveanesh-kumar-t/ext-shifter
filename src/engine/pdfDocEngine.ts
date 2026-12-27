import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import { marked } from 'marked';
import TurndownService from 'turndown';
import mammoth from 'mammoth';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { CompressionConfig, ExtraOutputFile } from '../types/shifter';
import {
  formatBytes,
  getBaseName,
  getPresetQuality,
  getTargetBytes,
  replaceExtension,
  toBlobPart,
} from './formatters';
import {
  canvasToBlob,
  decodeAnyImageToCanvas,
  flattenOnWhite,
  scaleCanvas,
} from './imageEngine';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, ' ');
}

function stripHtmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

function wrapHtmlDocument(bodyHtml: string, title: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title.replace(/</g, '&lt;')}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 40px auto; padding: 0 24px; line-height: 1.65; color: #0f172a; }
    pre { background: #f1f5f9; padding: 14px; border-radius: 8px; overflow-x: auto; }
    code { font-family: monospace; background: #f1f5f9; padding: 2px 5px; border-radius: 4px; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; }
    blockquote { border-left: 4px solid #6366f1; margin: 16px 0; padding-left: 16px; color: #475569; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

async function createPaginatedPdfFromText(text: string, title?: string): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  if (title) pdfDoc.setTitle(sanitizeWinAnsi(title));
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSize = 11;
  const lineHeight = 16;
  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 52;
  const maxWidth = pageWidth - margin * 2;

  const clean = sanitizeWinAnsi(text).replace(/\r\n/g, '\n');
  const rawParagraphs = clean.split('\n');
  const wrappedLines: string[] = [];

  for (const para of rawParagraphs) {
    if (!para.trim()) {
      wrappedLines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let currentLine = '';
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) wrappedLines.push(currentLine);
        // Handle ultra-long unspaced tokens
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth) {
              wrappedLines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) wrappedLines.push(currentLine);
  }

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  for (const line of wrappedLines) {
    if (y < margin + lineHeight) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
    if (line) {
      page.drawText(line, {
        x: margin,
        y,
        size: fontSize,
        font,
        color: rgb(0.08, 0.1, 0.14),
      });
    }
    y -= lineHeight;
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  return new Blob([toBlobPart(pdfBytes)], { type: 'application/pdf' });
}

async function createDocxFromText(text: string): Promise<Blob> {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const children = lines.map((line) => {
    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level =
        headingMatch[1].length === 1
          ? HeadingLevel.HEADING_1
          : headingMatch[1].length === 2
          ? HeadingLevel.HEADING_2
          : HeadingLevel.HEADING_3;
      return new Paragraph({ text: headingMatch[2], heading: level });
    }
    return new Paragraph({ children: [new TextRun(line)] });
  });
  const doc = new Document({ sections: [{ children }] });
  return Packer.toBlob(doc);
}

async function extractPdfTextPages(file: File): Promise<string[]> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    pages.push(strings.join(' '));
  }
  return pages;
}

async function renderPdfPagesToImages(
  file: File,
  targetImgFormat: 'PNG' | 'JPG' | 'WEBP',
  config: CompressionConfig
): Promise<{
  blob: Blob;
  filename: string;
  mimeType: string;
  notes: string;
  previewUrl?: string;
  extraFiles?: ExtraOutputFile[];
}> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const numPages = pdf.numPages;
  const base = getBaseName(file.name);
  const ext = targetImgFormat.toLowerCase();
  const mime =
    targetImgFormat === 'PNG'
      ? 'image/png'
      : targetImgFormat === 'WEBP'
      ? 'image/webp'
      : 'image/jpeg';

  const targetBytes = getTargetBytes(config);
  const perPageTarget = targetBytes ? Math.max(12 * 1024, Math.floor(targetBytes / numPages)) : null;

  let renderScale = config.mode === 'preset' && config.preset === 'ultra' ? 1.25 : 2.0;
  if (config.maxDimension > 0) {
    renderScale = Math.min(2.0, Math.max(0.75, config.maxDimension / 800));
  }

  const pageFiles: ExtraOutputFile[] = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: renderScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    let workingCanvas = config.maxDimension > 0 ? scaleCanvas(canvas, config.maxDimension, config.maxDimension) : canvas;
    let outBlob: Blob;

    if (targetImgFormat === 'PNG') {
      outBlob = await canvasToBlob(workingCanvas, 'image/png');
      if (perPageTarget && outBlob.size > perPageTarget) {
        let current = workingCanvas;
        for (let step = 0; step < 4 && outBlob.size > perPageTarget; step++) {
          current = scaleCanvas(current, Math.round(current.width * 0.78), Math.round(current.height * 0.78));
          outBlob = await canvasToBlob(current, 'image/png');
        }
      }
    } else if (perPageTarget) {
      let low = 0.1;
      let high = 0.94;
      let best: Blob | null = null;
      for (let iter = 0; iter < 7; iter++) {
        const mid = (low + high) / 2;
        const attempt = await canvasToBlob(workingCanvas, mime, mid);
        if (attempt.size <= perPageTarget) {
          best = attempt;
          low = mid;
        } else {
          high = mid;
        }
      }
      outBlob = best ?? (await canvasToBlob(workingCanvas, mime, 0.2));
    } else {
      outBlob = await canvasToBlob(workingCanvas, mime, getPresetQuality(config));
    }

    const pageName = numPages === 1 ? `${base}.${ext}` : `${base}-page-${i}.${ext}`;
    pageFiles.push({
      filename: pageName,
      blob: outBlob,
      mimeType: mime,
      size: outBlob.size,
      previewUrl: URL.createObjectURL(outBlob),
    });
  }

  if (pageFiles.length === 1) {
    const only = pageFiles[0];
    return {
      blob: only.blob,
      filename: only.filename,
      mimeType: only.mimeType,
      notes: `Rendered 1 PDF page to ${targetImgFormat}`,
      previewUrl: only.previewUrl,
      extraFiles: pageFiles,
    };
  }

  const zip = new JSZip();
  for (const pf of pageFiles) {
    zip.file(pf.filename, await pf.blob.arrayBuffer());
  }
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    blob: zipBlob,
    filename: `${base}-${ext}-pages.zip`,
    mimeType: 'application/zip',
    notes: `Rendered ${numPages} PDF pages to ${targetImgFormat} (bundled in ZIP + individual downloads)`,
    previewUrl: pageFiles[0].previewUrl,
    extraFiles: pageFiles,
  };
}

async function imagesToPdf(files: File[], config: CompressionConfig): Promise<{
  blob: Blob;
  filename: string;
  mimeType: string;
  notes: string;
}> {
  const pdfDoc = await PDFDocument.create();
  const targetBytes = getTargetBytes(config);
  const perImageBudget = targetBytes ? Math.max(15 * 1024, Math.floor((targetBytes * 0.92) / files.length)) : null;

  for (const file of files) {
    const { canvas } = await decodeAnyImageToCanvas(file);
    let working = config.maxDimension > 0 ? scaleCanvas(canvas, config.maxDimension, config.maxDimension) : canvas;

    // Embed PNG cleanly if uncompressed/light and PNG input, else JPEG when compressing
    const useJpeg = config.mode !== 'none' || file.type === 'image/jpeg' || file.name.toLowerCase().endsWith('.jpg');

    let embedded;
    if (!useJpeg && file.type === 'image/png' && config.maxDimension === 0) {
      const pngBytes = await file.arrayBuffer();
      embedded = await pdfDoc.embedPng(pngBytes);
    } else if (!useJpeg) {
      const pngBlob = await canvasToBlob(working, 'image/png');
      embedded = await pdfDoc.embedPng(await pngBlob.arrayBuffer());
    } else {
      const flat = flattenOnWhite(working);
      let quality = getPresetQuality(config);
      let jpgBlob = await canvasToBlob(flat, 'image/jpeg', quality);
      if (perImageBudget && jpgBlob.size > perImageBudget) {
        let current = flat;
        for (let step = 0; step < 5; step++) {
          let low = 0.1;
          let high = 0.9;
          let candidate: Blob | null = null;
          for (let iter = 0; iter < 6; iter++) {
            const mid = (low + high) / 2;
            const attempt = await canvasToBlob(current, 'image/jpeg', mid);
            if (attempt.size <= perImageBudget) {
              candidate = attempt;
              low = mid;
            } else {
              high = mid;
            }
          }
          if (candidate) {
            jpgBlob = candidate;
            break;
          }
          jpgBlob = await canvasToBlob(current, 'image/jpeg', 0.12);
          current = scaleCanvas(current, Math.round(current.width * 0.78), Math.round(current.height * 0.78));
        }
      }
      embedded = await pdfDoc.embedJpg(await jpgBlob.arrayBuffer());
    }

    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  const base = getBaseName(files[0].name);
  const outName = files.length === 1 ? `${base}.pdf` : `${base}-merged-${files.length}.pdf`;
  return {
    blob: new Blob([toBlobPart(outBytes)], { type: 'application/pdf' }),
    filename: outName,
    mimeType: 'application/pdf',
    notes: `Created ${files.length}-page PDF (${formatBytes(outBytes.length)})`,
  };
}

export async function compressPdfToTarget(
  file: File,
  config: CompressionConfig
): Promise<{ blob: Blob; filename: string; mimeType: string; notes: string }> {
  const originalBytes = new Uint8Array(await file.arrayBuffer());
  const targetBytes = getTargetBytes(config);

  // First try lossless structural re-serialization if mode is 'light' or 'none'
  if (config.mode === 'none' || (config.mode === 'preset' && config.preset === 'light')) {
    const doc = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
    const saved = await doc.save({ useObjectStreams: true });
    if (!targetBytes || saved.length <= targetBytes) {
      return {
        blob: new Blob([toBlobPart(saved)], { type: 'application/pdf' }),
        filename: `${getBaseName(file.name)}-compressed.pdf`,
        mimeType: 'application/pdf',
        notes: 'Lossless object-stream optimization',
      };
    }
  }

  // Deep rasterize & JPEG re-pack per page to hit MB -> KB target
  const pdf = await pdfjsLib.getDocument({ data: originalBytes }).promise;
  const numPages = pdf.numPages;

  const attempts: Array<{ scale: number; quality: number }> = targetBytes
    ? [
        { scale: 1.5, quality: 0.78 },
        { scale: 1.25, quality: 0.65 },
        { scale: 1.1, quality: 0.52 },
        { scale: 0.95, quality: 0.42 },
        { scale: 0.8, quality: 0.34 },
        { scale: 0.65, quality: 0.28 },
        { scale: 0.5, quality: 0.22 },
      ]
    : config.preset === 'ultra'
    ? [{ scale: 0.9, quality: 0.4 }]
    : [{ scale: 1.3, quality: 0.68 }];

  let bestBytes: Uint8Array = originalBytes;
  let usedNote = '';

  for (const attempt of attempts) {
    const outDoc = await PDFDocument.create();
    for (let i = 1; i <= numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: attempt.scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;

      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', attempt.quality);
      const jpgImg = await outDoc.embedJpg(await jpgBlob.arrayBuffer());
      const origViewport = page.getViewport({ scale: 1.0 });
      const newPage = outDoc.addPage([origViewport.width, origViewport.height]);
      newPage.drawImage(jpgImg, {
        x: 0,
        y: 0,
        width: origViewport.width,
        height: origViewport.height,
      });
    }
    const candidate = await outDoc.save({ useObjectStreams: true });
    bestBytes = candidate;
    usedNote = `${numPages} page(s) packed at ${Math.round(attempt.scale * 72)} DPI, ${Math.round(
      attempt.quality * 100
    )}% quality`;
    if (!targetBytes || candidate.length <= targetBytes) {
      break;
    }
  }

  return {
    blob: new Blob([toBlobPart(bestBytes)], { type: 'application/pdf' }),
    filename: `${getBaseName(file.name)}-compressed.pdf`,
    mimeType: 'application/pdf',
    notes: usedNote,
  };
}

export async function convertPdfOrDocFile(
  files: File[],
  shifterId: string,
  config: CompressionConfig
): Promise<{
  blob: Blob;
  filename: string;
  mimeType: string;
  notes: string;
  previewUrl?: string;
  extraFiles?: ExtraOutputFile[];
}> {
  const file = files[0];
  const base = getBaseName(file.name);

  switch (shifterId) {
    case 'pdf-to-png':
      return renderPdfPagesToImages(file, 'PNG', config);
    case 'pdf-to-jpg':
      return renderPdfPagesToImages(file, 'JPG', config);
    case 'pdf-to-webp':
      return renderPdfPagesToImages(file, 'WEBP', config);

    case 'png-to-pdf':
    case 'jpg-to-pdf':
    case 'webp-to-pdf':
    case 'bmp-to-pdf':
    case 'tiff-to-pdf':
    case 'svg-to-pdf':
      return imagesToPdf(files, config);

    case 'pdf-to-txt': {
      const pages = await extractPdfTextPages(file);
      const txt = pages.map((p, idx) => `--- Page ${idx + 1} ---\n${p}`).join('\n\n');
      return {
        blob: new Blob([txt], { type: 'text/plain' }),
        filename: replaceExtension(file.name, 'txt'),
        mimeType: 'text/plain',
        notes: `Extracted text from ${pages.length} PDF page(s)`,
      };
    }

    case 'txt-to-pdf': {
      const text = await file.text();
      const blob = await createPaginatedPdfFromText(text, base);
      return {
        blob,
        filename: replaceExtension(file.name, 'pdf'),
        mimeType: 'application/pdf',
        notes: 'Rendered paginated PDF from plain text',
      };
    }

    case 'pdf-to-html': {
      const pages = await extractPdfTextPages(file);
      const body = pages
        .map(
          (p, i) =>
            `<section><h3>Page ${i + 1}</h3><p>${p.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</p></section>`
        )
        .join('\n');
      const html = wrapHtmlDocument(body, base);
      return {
        blob: new Blob([html], { type: 'text/html' }),
        filename: replaceExtension(file.name, 'html'),
        mimeType: 'text/html',
        notes: `Converted ${pages.length} PDF page(s) to HTML`,
      };
    }

    case 'html-to-pdf': {
      const text = stripHtmlToText(await file.text());
      const blob = await createPaginatedPdfFromText(text, base);
      return {
        blob,
        filename: replaceExtension(file.name, 'pdf'),
        mimeType: 'application/pdf',
        notes: 'Converted HTML document to paginated PDF',
      };
    }

    case 'md-to-html': {
      const htmlFragment = await marked.parse(await file.text());
      const html = wrapHtmlDocument(htmlFragment, base);
      return {
        blob: new Blob([html], { type: 'text/html' }),
        filename: replaceExtension(file.name, 'html'),
        mimeType: 'text/html',
        notes: 'Compiled Markdown to styled HTML5',
      };
    }

    case 'html-to-md': {
      const md = turndown.turndown(await file.text());
      return {
        blob: new Blob([md], { type: 'text/markdown' }),
        filename: replaceExtension(file.name, 'md'),
        mimeType: 'text/markdown',
        notes: 'Converted HTML markup to Markdown',
      };
    }

    case 'md-to-txt': {
      const html = await marked.parse(await file.text());
      const txt = stripHtmlToText(html);
      return {
        blob: new Blob([txt], { type: 'text/plain' }),
        filename: replaceExtension(file.name, 'txt'),
        mimeType: 'text/plain',
        notes: 'Stripped Markdown formatting to plain text',
      };
    }

    case 'txt-to-md': {
      const txt = await file.text();
      const md = `# ${base}\n\n${txt}`;
      return {
        blob: new Blob([md], { type: 'text/markdown' }),
        filename: replaceExtension(file.name, 'md'),
        mimeType: 'text/markdown',
        notes: 'Formatted text as Markdown document',
      };
    }

    case 'html-to-txt': {
      const txt = stripHtmlToText(await file.text());
      return {
        blob: new Blob([txt], { type: 'text/plain' }),
        filename: replaceExtension(file.name, 'txt'),
        mimeType: 'text/plain',
        notes: 'Extracted readable text from HTML',
      };
    }

    case 'txt-to-html': {
      const escaped = (await file.text())
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const html = wrapHtmlDocument(`<pre>${escaped}</pre>`, base);
      return {
        blob: new Blob([html], { type: 'text/html' }),
        filename: replaceExtension(file.name, 'html'),
        mimeType: 'text/html',
        notes: 'Wrapped text in HTML5 document',
      };
    }

    case 'md-to-pdf': {
      const html = await marked.parse(await file.text());
      const txt = stripHtmlToText(html);
      const blob = await createPaginatedPdfFromText(txt, base);
      return {
        blob,
        filename: replaceExtension(file.name, 'pdf'),
        mimeType: 'application/pdf',
        notes: 'Rendered Markdown to paginated PDF',
      };
    }

    case 'docx-to-txt': {
      const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return {
        blob: new Blob([value], { type: 'text/plain' }),
        filename: replaceExtension(file.name, 'txt'),
        mimeType: 'text/plain',
        notes: 'Extracted plain text from Word (.docx)',
      };
    }

    case 'docx-to-html': {
      const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      const html = wrapHtmlDocument(value, base);
      return {
        blob: new Blob([html], { type: 'text/html' }),
        filename: replaceExtension(file.name, 'html'),
        mimeType: 'text/html',
        notes: 'Converted Word (.docx) to HTML5',
      };
    }

    case 'docx-to-md': {
      const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      const md = turndown.turndown(value);
      return {
        blob: new Blob([md], { type: 'text/markdown' }),
        filename: replaceExtension(file.name, 'md'),
        mimeType: 'text/markdown',
        notes: 'Converted Word (.docx) to Markdown',
      };
    }

    case 'docx-to-pdf': {
      const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      const blob = await createPaginatedPdfFromText(value, base);
      return {
        blob,
        filename: replaceExtension(file.name, 'pdf'),
        mimeType: 'application/pdf',
        notes: 'Rendered Word (.docx) text into PDF',
      };
    }

    case 'txt-to-docx': {
      const blob = await createDocxFromText(await file.text());
      return {
        blob,
        filename: replaceExtension(file.name, 'docx'),
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        notes: 'Generated Word (.docx) document from plain text',
      };
    }

    case 'md-to-docx': {
      const blob = await createDocxFromText(await file.text());
      return {
        blob,
        filename: replaceExtension(file.name, 'docx'),
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        notes: 'Generated Word (.docx) document from Markdown',
      };
    }

    case 'html-to-docx': {
      const txt = stripHtmlToText(await file.text());
      const blob = await createDocxFromText(txt);
      return {
        blob,
        filename: replaceExtension(file.name, 'docx'),
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        notes: 'Generated Word (.docx) document from HTML',
      };
    }

    default:
      throw new Error(`Unsupported PDF/Doc conversion: ${shifterId}`);
  }
}
