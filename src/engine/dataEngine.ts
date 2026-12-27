import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import yaml from 'js-yaml';
import { CompressionConfig } from '../types/shifter';
import { getBaseName, replaceExtension } from './formatters';

function parseCsvText(text: string, delimiter?: string): Record<string, unknown>[] {
  const result = Papa.parse<Record<string, unknown>>(text.trim(), {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true,
    delimiter,
  });
  if (result.errors.length && result.data.length === 0) {
    throw new Error(result.errors[0].message);
  }
  return result.data;
}

function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rowsToHtmlTable(rows: Record<string, unknown>[], title: string, minify = false): string {
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const thead = `<thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map((row) => `<tr>${headers.map((h) => `<td>${escapeHtml(row[h] ?? '')}</td>`).join('')}</tr>`)
    .join('')}</tbody>`;
  const table = `<table>${thead}${tbody}</table>`;
  if (minify) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${table}</body></html>`;
  }
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 24px; background: #f8fafc; color: #0f172a; }
    table { border-collapse: collapse; width: 100%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.1); }
    th, td { border: 1px solid #e2e8f0; padding: 10px 14px; text-align: left; }
    th { background: #1e293b; color: #f8fafc; font-weight: 600; }
    tr:nth-child(even) td { background: #f8fafc; }
  </style>
</head>
<body>
  <h2>${escapeHtml(title)}</h2>
  ${table}
</body>
</html>`;
}

function htmlTableToRows(htmlText: string): Record<string, string>[] {
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const table = doc.querySelector('table');
  if (!table) throw new Error('No <table> element found in HTML file.');
  const trs = Array.from(table.querySelectorAll('tr'));
  if (trs.length === 0) throw new Error('HTML table contains no rows.');

  const firstCells = Array.from(trs[0].querySelectorAll('th,td')).map((c) => c.textContent?.trim() || '');
  const hasHeader = trs[0].querySelectorAll('th').length > 0 || trs.length > 1;
  const headers = hasHeader ? firstCells.map((h, i) => h || `col_${i + 1}`) : firstCells.map((_, i) => `col_${i + 1}`);
  const dataRows = hasHeader ? trs.slice(1) : trs;

  return dataRows.map((tr) => {
    const cells = Array.from(tr.querySelectorAll('td,th'));
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx]?.textContent?.trim() ?? '';
    });
    return obj;
  });
}

function rowsToMarkdownTable(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const line1 = `| ${headers.join(' | ')} |`;
  const line2 = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map(
    (r) => `| ${headers.map((h) => String(r[h] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`
  );
  return [line1, line2, ...body].join('\n');
}

function markdownTableToRows(mdText: string): Record<string, string>[] {
  const lines = mdText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|'));
  if (lines.length < 2) throw new Error('No valid Markdown table found.');
  const splitRow = (line: string) =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  const headers = splitRow(lines[0]);
  const startIdx = /^[\s|:-]+$/.test(lines[1]) ? 2 : 1;
  return lines.slice(startIdx).map((line) => {
    const vals = splitRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
}

function objectToXml(obj: unknown, rootName = 'root', indent = 0): string {
  const pad = '  '.repeat(indent);
  const tag = rootName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'item';
  if (obj === null || obj === undefined) return `${pad}<${tag} />`;
  if (Array.isArray(obj)) {
    return obj.map((item) => objectToXml(item, 'item', indent)).join('\n');
  }
  if (typeof obj === 'object') {
    const entries = Object.entries(obj as Record<string, unknown>);
    if (!entries.length) return `${pad}<${tag} />`;
    const children = entries
      .map(([k, v]) =>
        Array.isArray(v)
          ? `${pad}  <${k.replace(/[^a-zA-Z0-9_-]/g, '_')}>\n${objectToXml(v, 'item', indent + 2)}\n${pad}  </${k.replace(/[^a-zA-Z0-9_-]/g, '_')}>`
          : objectToXml(v, k, indent + 1)
      )
      .join('\n');
    return `${pad}<${tag}>\n${children}\n${pad}</${tag}>`;
  }
  return `${pad}<${tag}>${escapeHtml(obj)}</${tag}>`;
}

function xmlNodeToJson(node: Element): unknown {
  const children = Array.from(node.children);
  const attrs: Record<string, string> = {};
  for (const attr of Array.from(node.attributes)) {
    attrs[`@${attr.name}`] = attr.value;
  }
  if (children.length === 0) {
    const text = node.textContent?.trim() ?? '';
    if (Object.keys(attrs).length === 0) return text;
    return { ...attrs, '#text': text };
  }
  const result: Record<string, unknown> = { ...attrs };
  for (const child of children) {
    const val = xmlNodeToJson(child);
    if (child.tagName in result) {
      const existing = result[child.tagName];
      result[child.tagName] = Array.isArray(existing) ? [...existing, val] : [existing, val];
    } else {
      result[child.tagName] = val;
    }
  }
  return result;
}

function parseXmlText(xmlText: string): unknown {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) throw new Error('Invalid XML syntax.');
  return { [doc.documentElement.tagName]: xmlNodeToJson(doc.documentElement) };
}

function sqlEscape(val: unknown): string {
  if (val === null || val === undefined || val === '') return 'NULL';
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function rowsToSql(rows: Record<string, unknown>[], tableName: string): string {
  if (!rows.length) return `-- Empty dataset for ${tableName}`;
  const safeTable = tableName.replace(/[^a-zA-Z0-9_]/g, '_') || 'imported_table';
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const safeCols = headers.map((h) => h.replace(/[^a-zA-Z0-9_]/g, '_') || 'col');
  const createCols = safeCols.map((c) => `  "${c}" TEXT`).join(',\n');
  const ddl = `CREATE TABLE IF NOT EXISTS "${safeTable}" (\n${createCols}\n);\n\n`;
  const inserts = rows
    .map(
      (r) =>
        `INSERT INTO "${safeTable}" (${safeCols.map((c) => `"${c}"`).join(', ')}) VALUES (${headers
          .map((h) => sqlEscape(r[h]))
          .join(', ')});`
    )
    .join('\n');
  return ddl + inserts;
}

function normalizeToArray(parsed: unknown): Record<string, unknown>[] {
  if (Array.isArray(parsed)) {
    return parsed.map((item) =>
      item && typeof item === 'object' ? (item as Record<string, unknown>) : { value: item }
    );
  }
  if (parsed && typeof parsed === 'object') {
    return [parsed as Record<string, unknown>];
  }
  throw new Error('JSON root must be an array or object.');
}

function rowsToXlsxBlob(rows: Record<string, unknown>[], sheetName = 'Sheet1'): Blob {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function xlsxFileToRows(file: File): Promise<Record<string, unknown>[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) throw new Error('Workbook contains no sheets.');
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet]);
}

export async function convertDataFile(
  file: File,
  shifterId: string,
  config: CompressionConfig
): Promise<{ blob: Blob; filename: string; mimeType: string; notes: string }> {
  const minify = config.mode !== 'none';
  const baseName = getBaseName(file.name);

  switch (shifterId) {
    case 'csv-to-json': {
      const rows = parseCsvText(await file.text());
      const json = minify ? JSON.stringify(rows) : JSON.stringify(rows, null, 2);
      return {
        blob: new Blob([json], { type: 'application/json' }),
        filename: replaceExtension(file.name, 'json'),
        mimeType: 'application/json',
        notes: `${rows.length} rows parsed${minify ? ' (minified)' : ''}`,
      };
    }
    case 'json-to-csv': {
      const rows = normalizeToArray(JSON.parse(await file.text()));
      const csv = Papa.unparse(rows);
      return {
        blob: new Blob([csv], { type: 'text/csv' }),
        filename: replaceExtension(file.name, 'csv'),
        mimeType: 'text/csv',
        notes: `${rows.length} records exported to RFC-4180 CSV`,
      };
    }
    case 'csv-to-tsv': {
      const rows = parseCsvText(await file.text());
      const tsv = Papa.unparse(rows, { delimiter: '\t' });
      return {
        blob: new Blob([tsv], { type: 'text/tab-separated-values' }),
        filename: replaceExtension(file.name, 'tsv'),
        mimeType: 'text/tab-separated-values',
        notes: `${rows.length} rows converted to TSV`,
      };
    }
    case 'tsv-to-csv': {
      const rows = parseCsvText(await file.text(), '\t');
      const csv = Papa.unparse(rows);
      return {
        blob: new Blob([csv], { type: 'text/csv' }),
        filename: replaceExtension(file.name, 'csv'),
        mimeType: 'text/csv',
        notes: `${rows.length} rows converted to CSV`,
      };
    }
    case 'csv-to-xlsx': {
      const rows = parseCsvText(await file.text());
      return {
        blob: rowsToXlsxBlob(rows, baseName),
        filename: replaceExtension(file.name, 'xlsx'),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        notes: `${rows.length} rows written to Excel workbook`,
      };
    }
    case 'xlsx-to-csv': {
      const rows = await xlsxFileToRows(file);
      const csv = Papa.unparse(rows);
      return {
        blob: new Blob([csv], { type: 'text/csv' }),
        filename: replaceExtension(file.name, 'csv'),
        mimeType: 'text/csv',
        notes: `${rows.length} Excel rows exported`,
      };
    }
    case 'json-to-xlsx': {
      const rows = normalizeToArray(JSON.parse(await file.text()));
      return {
        blob: rowsToXlsxBlob(rows, baseName),
        filename: replaceExtension(file.name, 'xlsx'),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        notes: `${rows.length} JSON items written to XLSX`,
      };
    }
    case 'xlsx-to-json': {
      const rows = await xlsxFileToRows(file);
      const json = minify ? JSON.stringify(rows) : JSON.stringify(rows, null, 2);
      return {
        blob: new Blob([json], { type: 'application/json' }),
        filename: replaceExtension(file.name, 'json'),
        mimeType: 'application/json',
        notes: `${rows.length} rows extracted${minify ? ' (minified)' : ''}`,
      };
    }
    case 'json-to-yaml': {
      const parsed = JSON.parse(await file.text());
      const out = yaml.dump(parsed, { lineWidth: 120 });
      return {
        blob: new Blob([out], { type: 'text/yaml' }),
        filename: replaceExtension(file.name, 'yaml'),
        mimeType: 'text/yaml',
        notes: 'Converted JSON to YAML',
      };
    }
    case 'yaml-to-json': {
      const parsed = yaml.load(await file.text());
      const json = minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
      return {
        blob: new Blob([json], { type: 'application/json' }),
        filename: replaceExtension(file.name, 'json'),
        mimeType: 'application/json',
        notes: `YAML parsed to JSON${minify ? ' (minified)' : ''}`,
      };
    }
    case 'json-to-xml': {
      const parsed = JSON.parse(await file.text());
      const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>\n${objectToXml(parsed, 'root')}`;
      const finalXml = minify ? xmlBody.replace(/>\s+</g, '><') : xmlBody;
      return {
        blob: new Blob([finalXml], { type: 'application/xml' }),
        filename: replaceExtension(file.name, 'xml'),
        mimeType: 'application/xml',
        notes: `Serialized to XML${minify ? ' (minified)' : ''}`,
      };
    }
    case 'xml-to-json': {
      const parsed = parseXmlText(await file.text());
      const json = minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
      return {
        blob: new Blob([json], { type: 'application/json' }),
        filename: replaceExtension(file.name, 'json'),
        mimeType: 'application/json',
        notes: `Parsed XML tree to JSON${minify ? ' (minified)' : ''}`,
      };
    }
    case 'yaml-to-xml': {
      const parsed = yaml.load(await file.text());
      const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>\n${objectToXml(parsed, 'root')}`;
      const finalXml = minify ? xmlBody.replace(/>\s+</g, '><') : xmlBody;
      return {
        blob: new Blob([finalXml], { type: 'application/xml' }),
        filename: replaceExtension(file.name, 'xml'),
        mimeType: 'application/xml',
        notes: 'Transformed YAML to XML',
      };
    }
    case 'xml-to-yaml': {
      const parsed = parseXmlText(await file.text());
      const out = yaml.dump(parsed, { lineWidth: 120 });
      return {
        blob: new Blob([out], { type: 'text/yaml' }),
        filename: replaceExtension(file.name, 'yaml'),
        mimeType: 'text/yaml',
        notes: 'Transformed XML to YAML',
      };
    }
    case 'csv-to-html': {
      const rows = parseCsvText(await file.text());
      const html = rowsToHtmlTable(rows, baseName, minify);
      return {
        blob: new Blob([html], { type: 'text/html' }),
        filename: replaceExtension(file.name, 'html'),
        mimeType: 'text/html',
        notes: `${rows.length} rows rendered as HTML table`,
      };
    }
    case 'html-to-csv': {
      const rows = htmlTableToRows(await file.text());
      const csv = Papa.unparse(rows);
      return {
        blob: new Blob([csv], { type: 'text/csv' }),
        filename: replaceExtension(file.name, 'csv'),
        mimeType: 'text/csv',
        notes: `${rows.length} HTML table rows extracted`,
      };
    }
    case 'csv-to-md': {
      const rows = parseCsvText(await file.text());
      const md = rowsToMarkdownTable(rows);
      return {
        blob: new Blob([md], { type: 'text/markdown' }),
        filename: replaceExtension(file.name, 'md'),
        mimeType: 'text/markdown',
        notes: `${rows.length} rows formatted as Markdown table`,
      };
    }
    case 'md-to-csv': {
      const rows = markdownTableToRows(await file.text());
      const csv = Papa.unparse(rows);
      return {
        blob: new Blob([csv], { type: 'text/csv' }),
        filename: replaceExtension(file.name, 'csv'),
        mimeType: 'text/csv',
        notes: `${rows.length} Markdown table rows converted`,
      };
    }
    case 'xlsx-to-html': {
      const rows = await xlsxFileToRows(file);
      const html = rowsToHtmlTable(rows, baseName, minify);
      return {
        blob: new Blob([html], { type: 'text/html' }),
        filename: replaceExtension(file.name, 'html'),
        mimeType: 'text/html',
        notes: `${rows.length} Excel rows rendered to HTML`,
      };
    }
    case 'html-to-xlsx': {
      const rows = htmlTableToRows(await file.text());
      return {
        blob: rowsToXlsxBlob(rows, baseName),
        filename: replaceExtension(file.name, 'xlsx'),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        notes: `${rows.length} HTML rows written to XLSX`,
      };
    }
    case 'csv-to-sql': {
      const rows = parseCsvText(await file.text());
      const sql = rowsToSql(rows, baseName);
      return {
        blob: new Blob([sql], { type: 'application/sql' }),
        filename: replaceExtension(file.name, 'sql'),
        mimeType: 'application/sql',
        notes: `Generated CREATE TABLE + ${rows.length} INSERT statements`,
      };
    }
    case 'json-to-sql': {
      const rows = normalizeToArray(JSON.parse(await file.text()));
      const sql = rowsToSql(rows, baseName);
      return {
        blob: new Blob([sql], { type: 'application/sql' }),
        filename: replaceExtension(file.name, 'sql'),
        mimeType: 'application/sql',
        notes: `Generated CREATE TABLE + ${rows.length} INSERT statements`,
      };
    }
    default:
      throw new Error(`Unsupported data conversion: ${shifterId}`);
  }
}

export function minifyTextPayload(text: string, ext: string): { output: string; note: string } {
  if (ext === 'json') {
    const minified = JSON.stringify(JSON.parse(text));
    return { output: minified, note: 'JSON whitespace stripped' };
  }
  if (ext === 'xml' || ext === 'svg') {
    const minified = text.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').trim();
    return { output: minified, note: `${ext.toUpperCase()} tags compacted` };
  }
  if (ext === 'html' || ext === 'htm') {
    const minified = text
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return { output: minified, note: 'HTML comments & whitespace stripped' };
  }
  if (ext === 'css') {
    const minified = text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s*([{}:;,])\s*/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    return { output: minified, note: 'CSS minified' };
  }
  return {
    output: text.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n'),
    note: 'Trailing whitespace compacted',
  };
}
