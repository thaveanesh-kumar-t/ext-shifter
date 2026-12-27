import { ShifterCategory, ShifterDefinition } from '../types/shifter';

const ACCEPT_MAP: Record<string, string> = {
  PNG: '.png,image/png',
  JPG: '.jpg,.jpeg,image/jpeg',
  WEBP: '.webp,image/webp',
  BMP: '.bmp,image/bmp',
  ICO: '.ico,image/x-icon,image/vnd.microsoft.icon',
  GIF: '.gif,image/gif',
  SVG: '.svg,image/svg+xml',
  TIFF: '.tif,.tiff,image/tiff',
  AVIF: '.avif,image/avif',
  PDF: '.pdf,application/pdf',
  TXT: '.txt,text/plain',
  MD: '.md,.markdown,text/markdown',
  HTML: '.html,.htm,text/html',
  DOCX: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  CSV: '.csv,text/csv',
  TSV: '.tsv,text/tab-separated-values',
  JSON: '.json,application/json',
  YAML: '.yaml,.yml,text/yaml',
  XML: '.xml,application/xml,text/xml',
  XLSX: '.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  SQL: '.sql,application/sql',
  MP3: '.mp3,audio/mpeg',
  WAV: '.wav,audio/wav',
  OGG: '.ogg,audio/ogg',
  M4A: '.m4a,.aac,audio/mp4,audio/aac',
  FLAC: '.flac,audio/flac',
  WEBM: '.webm,audio/webm',
  ZIP: '.zip,application/zip',
  GZ: '.gz,application/gzip',
  BASE64: '.txt,.b64,text/plain',
  FILE: '*/*',
  FILES: '*/*',
};

interface ShifterSpec {
  from: string;
  to: string;
  category: ShifterCategory;
  description: string;
  supportsCompression?: boolean;
  allowMultiple?: boolean;
  popular?: boolean;
  id?: string;
}

function makeShifter(spec: ShifterSpec, reverseId?: string): ShifterDefinition {
  const from = spec.from.toUpperCase();
  const to = spec.to.toUpperCase();
  return {
    id: spec.id ?? `${from.toLowerCase()}-to-${to.toLowerCase()}`,
    from,
    to,
    fromLabel: from,
    toLabel: to,
    category: spec.category,
    description: spec.description,
    accepts: ACCEPT_MAP[from] ?? '*/*',
    supportsCompression: spec.supportsCompression ?? false,
    allowMultiple: spec.allowMultiple ?? false,
    reverseId,
    popular: spec.popular ?? false,
  };
}

function makePair(
  a: string,
  b: string,
  category: ShifterCategory,
  descAB: string,
  descBA: string,
  opts?: {
    compAB?: boolean;
    compBA?: boolean;
    multiAB?: boolean;
    multiBA?: boolean;
    popular?: boolean;
  }
): [ShifterDefinition, ShifterDefinition] {
  const idAB = `${a.toLowerCase()}-to-${b.toLowerCase()}`;
  const idBA = `${b.toLowerCase()}-to-${a.toLowerCase()}`;
  return [
    makeShifter(
      {
        from: a,
        to: b,
        category,
        description: descAB,
        supportsCompression: opts?.compAB,
        allowMultiple: opts?.multiAB,
        popular: opts?.popular,
      },
      idBA
    ),
    makeShifter(
      {
        from: b,
        to: a,
        category,
        description: descBA,
        supportsCompression: opts?.compBA,
        allowMultiple: opts?.multiBA,
        popular: opts?.popular,
      },
      idAB
    ),
  ];
}

export const SHIFTERS: ShifterDefinition[] = [
  // ======================== IMAGE SHIFTERS (33) ========================
  ...makePair(
    'PNG',
    'JPG',
    'Image',
    'Convert lossless PNG images to compact JPG with optional MB-to-KB target compression.',
    'Convert JPG photos into lossless PNG with transparency support.',
    { compAB: true, compBA: true, popular: true }
  ),
  ...makePair(
    'PNG',
    'WEBP',
    'Image',
    'Shift PNG graphics to ultra-lightweight WebP for fast web delivery.',
    'Decode WebP images back to universally supported PNG.',
    { compAB: true, compBA: true, popular: true }
  ),
  ...makePair(
    'JPG',
    'WEBP',
    'Image',
    'Convert JPG photos to modern WebP with smaller KB footprint.',
    'Convert WebP images to standard JPG format.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'PNG',
    'BMP',
    'Image',
    'Export PNG images to uncompressed 24-bit Windows BMP.',
    'Compress raw BMP bitmaps into crisp PNG images.',
    { compAB: false, compBA: true }
  ),
  ...makePair(
    'JPG',
    'BMP',
    'Image',
    'Convert JPG photos to uncompressed BMP raster format.',
    'Convert large BMP bitmaps into compact JPGs.',
    { compAB: false, compBA: true }
  ),
  ...makePair(
    'WEBP',
    'BMP',
    'Image',
    'Convert WebP images into raw BMP bitmaps.',
    'Convert BMP bitmaps into modern compressed WebP.',
    { compAB: false, compBA: true }
  ),
  ...makePair(
    'PNG',
    'ICO',
    'Image',
    'Generate crisp Windows/favicon .ico icons from PNG images.',
    'Extract the highest-resolution PNG image from an .ico file.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'JPG',
    'ICO',
    'Image',
    'Create .ico favicon or desktop icons from any JPG image.',
    'Convert .ico icon files into standard JPG images.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'PNG',
    'GIF',
    'Image',
    'Encode PNG images into 256-color GIF format.',
    'Extract crisp PNG frames from GIF files.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'JPG',
    'GIF',
    'Image',
    'Convert JPG photos into GIF format.',
    'Convert GIF files into compact JPG images.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'WEBP',
    'GIF',
    'Image',
    'Convert WebP images into classic GIF format.',
    'Convert GIF files into modern lightweight WebP.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'SVG',
    'PNG',
    'Image',
    'Rasterize scalable SVG vectors into high-DPI PNG images.',
    'Wrap PNG raster graphics into a scalable SVG container.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'SVG',
    'JPG',
    'Image',
    'Render SVG vector artwork into compressed JPG photos.',
    'Embed JPG images inside a clean SVG wrapper.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'SVG',
    'WEBP',
    'Image',
    'Render SVG vector graphics directly into WebP.',
    'Wrap WebP images into an SVG container.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'TIFF',
    'PNG',
    'Image',
    'Decode multi-byte TIFF scans into lossless PNG.',
    'Encode PNG graphics into archival TIFF format.',
    { compAB: true, compBA: false }
  ),
  ...makePair(
    'TIFF',
    'JPG',
    'Image',
    'Convert heavy TIFF scans into compact JPG images.',
    'Convert JPG photos into TIFF format.',
    { compAB: true, compBA: false }
  ),
  makeShifter({
    from: 'AVIF',
    to: 'PNG',
    category: 'Image',
    description: 'Decode modern AVIF images into widely compatible PNG.',
    supportsCompression: true,
  }),
  makeShifter({
    from: 'AVIF',
    to: 'JPG',
    category: 'Image',
    description: 'Convert AVIF images to universal JPG with target KB compression.',
    supportsCompression: true,
  }),
  makeShifter({
    from: 'AVIF',
    to: 'WEBP',
    category: 'Image',
    description: 'Transcode AVIF images to WebP format.',
    supportsCompression: true,
  }),

  // ======================== PDF & DOCS SHIFTERS (24) ========================
  ...makePair(
    'PDF',
    'PNG',
    'PDF & Docs',
    'Render every PDF page as crisp PNG images (single PNG or bundled ZIP).',
    'Combine one or multiple PNG images into a multi-page PDF document.',
    { compAB: true, compBA: true, multiBA: true, popular: true }
  ),
  ...makePair(
    'PDF',
    'JPG',
    'PDF & Docs',
    'Convert PDF pages to JPG images with adjustable quality and KB target.',
    'Merge one or multiple JPG photos into a clean PDF file.',
    { compAB: true, compBA: true, multiBA: true, popular: true }
  ),
  ...makePair(
    'PDF',
    'WEBP',
    'PDF & Docs',
    'Render PDF pages to ultra-compact WebP images.',
    'Convert WebP images into a PDF document.',
    { compAB: true, compBA: true, multiBA: true }
  ),
  ...makePair(
    'PDF',
    'TXT',
    'PDF & Docs',
    'Extract all readable text across every page of a PDF.',
    'Generate a clean paginated PDF from plain TXT files.',
    { compAB: false, compBA: false, popular: true }
  ),
  ...makePair(
    'PDF',
    'HTML',
    'PDF & Docs',
    'Extract PDF page text into a structured HTML5 webpage.',
    'Convert HTML documents into a downloadable PDF.',
    { compAB: false, compBA: false }
  ),
  ...makePair(
    'MD',
    'HTML',
    'PDF & Docs',
    'Compile Markdown into clean, styled HTML5.',
    'Convert HTML markup back into clean Markdown.',
    { compAB: true, compBA: false }
  ),
  ...makePair(
    'MD',
    'TXT',
    'PDF & Docs',
    'Strip Markdown syntax into clean plain text.',
    'Wrap plain text into a formatted Markdown document.',
    { compAB: false, compBA: false }
  ),
  ...makePair(
    'HTML',
    'TXT',
    'PDF & Docs',
    'Extract clean readable text from HTML files.',
    'Wrap plain text inside a valid HTML5 document.',
    { compAB: false, compBA: true }
  ),
  ...makePair(
    'DOCX',
    'TXT',
    'PDF & Docs',
    'Extract plain text from Word (.docx) documents.',
    'Create a real Word (.docx) file from plain text.',
    { compAB: false, compBA: false }
  ),
  ...makePair(
    'DOCX',
    'HTML',
    'PDF & Docs',
    'Convert Word (.docx) documents into semantic HTML.',
    'Convert HTML documents into editable Word (.docx) files.',
    { compAB: true, compBA: false }
  ),
  ...makePair(
    'DOCX',
    'MD',
    'PDF & Docs',
    'Transform Word (.docx) content into clean Markdown.',
    'Build a formatted Word (.docx) file from Markdown.',
    { compAB: false, compBA: false }
  ),
  makeShifter({
    from: 'MD',
    to: 'PDF',
    category: 'PDF & Docs',
    description: 'Render Markdown files directly into a paginated PDF.',
  }),
  makeShifter({
    from: 'DOCX',
    to: 'PDF',
    category: 'PDF & Docs',
    description: 'Convert Word (.docx) documents into a portable PDF.',
  }),
  makeShifter({
    from: 'BMP',
    to: 'PDF',
    category: 'PDF & Docs',
    description: 'Convert BMP images into a compressed PDF document.',
    supportsCompression: true,
    allowMultiple: true,
  }),
  makeShifter({
    from: 'TIFF',
    to: 'PDF',
    category: 'PDF & Docs',
    description: 'Convert scanned TIFF images into a portable PDF.',
    supportsCompression: true,
    allowMultiple: true,
  }),
  makeShifter({
    from: 'SVG',
    to: 'PDF',
    category: 'PDF & Docs',
    description: 'Render SVG graphics onto a crisp PDF page.',
    supportsCompression: true,
  }),

  // ======================== DATA & CODE SHIFTERS (22) ========================
  ...makePair(
    'CSV',
    'JSON',
    'Data & Code',
    'Parse CSV spreadsheets into structured JSON arrays.',
    'Flatten JSON object arrays into RFC-4180 CSV tables.',
    { compAB: true, compBA: false, popular: true }
  ),
  ...makePair(
    'CSV',
    'XLSX',
    'Data & Code',
    'Convert CSV files into native Excel (.xlsx) workbooks.',
    'Export Excel (.xlsx) sheets into clean CSV files.',
    { compAB: false, compBA: false, popular: true }
  ),
  ...makePair(
    'JSON',
    'XLSX',
    'Data & Code',
    'Turn JSON data arrays into formatted Excel (.xlsx) spreadsheets.',
    'Extract Excel (.xlsx) rows directly into JSON objects.',
    { compAB: false, compBA: true }
  ),
  ...makePair(
    'CSV',
    'TSV',
    'Data & Code',
    'Switch comma-separated CSV into tab-separated TSV.',
    'Convert tab-separated TSV into standard CSV.',
    { compAB: false, compBA: false }
  ),
  ...makePair(
    'JSON',
    'YAML',
    'Data & Code',
    'Convert JSON configs into human-friendly YAML.',
    'Parse YAML configuration files into strict JSON.',
    { compAB: false, compBA: true, popular: true }
  ),
  ...makePair(
    'JSON',
    'XML',
    'Data & Code',
    'Serialize JSON objects into well-formed XML.',
    'Parse XML documents into clean JSON structures.',
    { compAB: true, compBA: true }
  ),
  ...makePair(
    'YAML',
    'XML',
    'Data & Code',
    'Transform YAML data into structured XML.',
    'Convert XML trees into readable YAML.',
    { compAB: true, compBA: false }
  ),
  ...makePair(
    'CSV',
    'HTML',
    'Data & Code',
    'Render CSV data into a styled HTML table.',
    'Scrape HTML <table> elements into a downloadable CSV.',
    { compAB: true, compBA: false }
  ),
  ...makePair(
    'CSV',
    'MD',
    'Data & Code',
    'Format CSV spreadsheets into a GitHub-flavored Markdown table.',
    'Parse Markdown tables back into CSV spreadsheets.',
    { compAB: false, compBA: false }
  ),
  ...makePair(
    'XLSX',
    'HTML',
    'Data & Code',
    'Export Excel (.xlsx) worksheets as styled HTML tables.',
    'Convert HTML tables into native Excel (.xlsx) spreadsheets.',
    { compAB: true, compBA: false }
  ),
  makeShifter({
    from: 'CSV',
    to: 'SQL',
    category: 'Data & Code',
    description: 'Generate SQL CREATE TABLE and INSERT statements from CSV.',
  }),
  makeShifter({
    from: 'JSON',
    to: 'SQL',
    category: 'Data & Code',
    description: 'Generate SQL INSERT statements from JSON record arrays.',
  }),

  // ======================== AUDIO SHIFTERS (10) ========================
  ...makePair(
    'MP3',
    'WAV',
    'Audio',
    'Decode MP3 audio into uncompressed 16-bit PCM WAV.',
    'Encode WAV audio into compact MP3 with bitrate & KB target compression.',
    { compAB: false, compBA: true, popular: true }
  ),
  makeShifter({
    from: 'OGG',
    to: 'WAV',
    category: 'Audio',
    description: 'Decode OGG Vorbis audio into lossless WAV.',
  }),
  makeShifter({
    from: 'OGG',
    to: 'MP3',
    category: 'Audio',
    description: 'Transcode OGG audio to universally compatible MP3.',
    supportsCompression: true,
  }),
  makeShifter({
    from: 'M4A',
    to: 'WAV',
    category: 'Audio',
    description: 'Convert M4A / AAC audio recordings to WAV.',
  }),
  makeShifter({
    from: 'M4A',
    to: 'MP3',
    category: 'Audio',
    description: 'Transcode M4A / AAC files into MP3 with KB compression.',
    supportsCompression: true,
  }),
  makeShifter({
    from: 'FLAC',
    to: 'WAV',
    category: 'Audio',
    description: 'Unpack lossless FLAC audio into PCM WAV.',
  }),
  makeShifter({
    from: 'FLAC',
    to: 'MP3',
    category: 'Audio',
    description: 'Compress large FLAC tracks into portable MP3.',
    supportsCompression: true,
  }),
  makeShifter({
    from: 'WEBM',
    to: 'WAV',
    category: 'Audio',
    description: 'Extract audio from WebM containers into WAV.',
  }),
  makeShifter({
    from: 'WEBM',
    to: 'MP3',
    category: 'Audio',
    description: 'Extract and compress WebM audio into MP3.',
    supportsCompression: true,
  }),

  // ======================== ARCHIVE & UTILITY SHIFTERS (6) ========================
  ...makePair(
    'FILES',
    'ZIP',
    'Archive & Utility',
    'Bundle and compress multiple files of any kind into a single .zip archive.',
    'Extract every file inside a .zip archive for instant download.',
    { compAB: true, compBA: false, multiAB: true, popular: true }
  ),
  ...makePair(
    'FILE',
    'GZ',
    'Archive & Utility',
    'Compress any file into a compact .gz (GZIP) stream.',
    'Decompress .gz (GZIP) files back to their original binary.',
    { compAB: true, compBA: false }
  ),
  ...makePair(
    'FILE',
    'BASE64',
    'Archive & Utility',
    'Encode any binary or text file into a Base64 text payload.',
    'Decode Base64 text or data URIs back into a downloadable file.',
    { compAB: false, compBA: false }
  ),
];

export const SHIFTER_MAP = new Map<string, ShifterDefinition>(
  SHIFTERS.map((s) => [s.id, s])
);

export const CATEGORIES: ShifterCategory[] = [
  'Image',
  'PDF & Docs',
  'Data & Code',
  'Audio',
  'Archive & Utility',
];
