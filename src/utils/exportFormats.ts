import {
  AdobeStockCategory,
  ContentType,
  StockMetadataResult,
  cleanKeyword,
  escapeCsvField,
} from './metadataUtils';
import {
  PlatformAdaptedMetadata,
  PlatformId,
  PlatformProfile,
  adaptMetadataToPlatform,
  buildPlatformBatchCSV,
  formatPlatformCSVRow,
} from './platformProfiles';

export interface BatchExportRecord {
  filename: string;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  baseMetadata: StockMetadataResult;
  platformOverrides?: Partial<Record<PlatformId, Partial<PlatformAdaptedMetadata>>>;
}

export interface BulkEditOperation {
  prependKeywords?: string[];
  appendKeywords?: string[];
  removeKeywords?: string[];
  category?: AdobeStockCategory;
  contentType?: ContentType;
  isLikelyGenerativeAI?: boolean;
  titlePrefix?: string;
  titleSuffix?: string;
}

export function computeImageSignature(
  file: { name: string; size: number; type: string },
  dataUrl?: string
): string {
  const head = dataUrl ? dataUrl.slice(0, 128) : '';
  const tail = dataUrl && dataUrl.length > 128 ? dataUrl.slice(-128) : '';
  return `${file.name.toLowerCase()}::${file.size}::${file.type}::${head.length}:${tail.length}`;
}

export function resolveAdaptedMetadata(
  record: BatchExportRecord,
  profile: PlatformProfile
): PlatformAdaptedMetadata {
  const autoAdapted = adaptMetadataToPlatform(record.baseMetadata, profile, {
    width: record.width,
    height: record.height,
  });
  const customOverride = record.platformOverrides?.[profile.id];
  if (!customOverride) return autoAdapted;

  const mergedKeywords = customOverride.keywords
    ? customOverride.keywords.slice(0, profile.keywordRules.maxCount)
    : autoAdapted.keywords;

  return {
    ...autoAdapted,
    ...customOverride,
    keywords: mergedKeywords,
    tags: mergedKeywords.slice(0, 25).map((k) => `#${k.replace(/\s+/g, '')}`),
  };
}

export function applyBulkMetadataEdit(
  base: StockMetadataResult,
  op: BulkEditOperation
): StockMetadataResult {
  let title = base.title;
  if (op.titlePrefix && !title.toLowerCase().startsWith(op.titlePrefix.trim().toLowerCase())) {
    title = `${op.titlePrefix.trim()} ${title}`.trim();
  }
  if (op.titleSuffix && !title.toLowerCase().endsWith(op.titleSuffix.trim().toLowerCase())) {
    title = `${title} ${op.titleSuffix.trim()}`.trim();
  }

  const removeSet = new Set((op.removeKeywords || []).map((k) => cleanKeyword(k)).filter(Boolean));
  const prependClean = (op.prependKeywords || []).map((k) => cleanKeyword(k)).filter(Boolean);
  const appendClean = (op.appendKeywords || []).map((k) => cleanKeyword(k)).filter(Boolean);

  const combined = [...prependClean, ...base.keywords, ...appendClean];
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const kw of combined) {
    const cleaned = cleanKeyword(kw);
    if (!cleaned || removeSet.has(cleaned) || seen.has(cleaned)) continue;
    seen.add(cleaned);
    deduped.push(cleaned);
    if (deduped.length >= 80) break;
  }

  return {
    ...base,
    title,
    keywords: deduped,
    category: op.category ?? base.category,
    contentType: op.contentType ?? base.contentType,
    generativeAIDisclosure: {
      ...base.generativeAIDisclosure,
      isLikelyGenerativeAI:
        typeof op.isLikelyGenerativeAI === 'boolean'
          ? op.isLikelyGenerativeAI
          : base.generativeAIDisclosure.isLikelyGenerativeAI,
    },
  };
}

export function buildGenericBatchCSV(records: BatchExportRecord[]): string {
  const headers = [
    'Filename',
    'Title',
    'Description',
    'Keywords (Top 49)',
    'All Keywords',
    'Category',
    'Content Type',
    'AI Generated',
    'AI Disclosure Note',
  ];
  const rows = records.map((r) => [
    escapeCsvField(r.filename),
    escapeCsvField(r.baseMetadata.title),
    escapeCsvField(r.baseMetadata.description),
    escapeCsvField(r.baseMetadata.keywords.slice(0, 49).join(', ')),
    escapeCsvField(r.baseMetadata.keywords.join(', ')),
    escapeCsvField(r.baseMetadata.category),
    escapeCsvField(r.baseMetadata.contentType),
    escapeCsvField(r.baseMetadata.generativeAIDisclosure.isLikelyGenerativeAI ? 'Yes' : 'No'),
    escapeCsvField(r.baseMetadata.generativeAIDisclosure.suggestion),
  ]);
  return `\uFEFF${headers.map((h) => escapeCsvField(h)).join(',')}\n${rows
    .map((r) => r.join(','))
    .join('\n')}\n`;
}

export function buildBatchJSON(
  records: BatchExportRecord[],
  selectedProfiles: PlatformProfile[]
): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    totalAssets: records.length,
    platforms: selectedProfiles.map((p) => ({
      id: p.id,
      name: p.name,
      verificationStatus: p.verificationStatus,
      maxKeywords: p.keywordRules.maxCount,
    })),
    assets: records.map((r) => {
      const platformMetadata: Record<string, PlatformAdaptedMetadata> = {};
      for (const profile of selectedProfiles) {
        platformMetadata[profile.id] = resolveAdaptedMetadata(r, profile);
      }
      return {
        filename: r.filename,
        fileSize: r.fileSize,
        mimeType: r.mimeType,
        masterMetadata: r.baseMetadata,
        platformMetadata,
      };
    }),
  };
  return JSON.stringify(payload, null, 2);
}

// Pure TypeScript CRC-32 implementation for PKZIP & XLSX archives
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  content: string | Uint8Array;
}

export function buildZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // General purpose bit flag (bit 11 = UTF-8)
    lv.setUint16(8, 0, true); // Compression method (0 = STORE)
    lv.setUint16(10, 0, true); // Last mod file time
    lv.setUint16(12, 0x5821, true); // Last mod file date
    lv.setUint32(14, crc, true); // CRC-32
    lv.setUint32(18, size, true); // Compressed size
    lv.setUint32(22, size, true); // Uncompressed size
    lv.setUint16(26, nameBytes.length, true); // File name length
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory file header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central file header signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed to extract
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Compression method (0 = STORE)
    cv.setUint16(12, 0, true); // File time
    cv.setUint16(14, 0x5821, true); // File date
    cv.setUint32(16, crc, true); // CRC-32
    cv.setUint32(20, size, true); // Compressed size
    cv.setUint32(24, size, true); // Uncompressed size
    cv.setUint16(28, nameBytes.length, true); // File name length
    cv.setUint16(30, 0, true); // Extra field length
    cv.setUint16(32, 0, true); // File comment length
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal file attributes
    cv.setUint32(38, 0, true); // External file attributes
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((acc, c) => acc + c.length, 0);

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // EOCD signature
  ev.setUint16(4, 0, true); // Number of this disk
  ev.setUint16(6, 0, true); // Disk where central directory starts
  ev.setUint16(8, entries.length, true); // Number of central directory records on this disk
  ev.setUint16(10, entries.length, true); // Total number of central directory records
  ev.setUint32(12, centralSize, true); // Size of central directory
  ev.setUint32(16, offset, true); // Offset of start of central directory
  ev.setUint16(20, 0, true); // Comment length

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of localChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  output.set(eocd, cursor);
  return output;
}

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

export interface ExcelSheetInput {
  name: string;
  headers: string[];
  rows: string[][];
}

export function buildExcelXlsxArchive(sheets: ExcelSheetInput[]): Uint8Array {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'Metadata', headers: ['Filename'], rows: [] }];

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${safeSheets
      .map((s, i) => {
        const cleanSheetName = escapeXml(s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Sheet${i + 1}`);
        return `<sheet name="${cleanSheetName}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`;
      })
      .join('\n    ')}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('\n  ')}
</Relationships>`;

  const entries: ZipEntryInput[] = [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
  ];

  safeSheets.forEach((sheet, idx) => {
    const allRows = [sheet.headers, ...sheet.rows];
    const rowsXml = allRows
      .map((row, rIdx) => {
        const rowNum = rIdx + 1;
        const cellsXml = row
          .map((cellValue, cIdx) => {
            const cellRef = `${columnLetter(cIdx)}${rowNum}`;
            // Strip surrounding CSV quotes if present
            const unquoted =
              cellValue.startsWith('"') && cellValue.endsWith('"')
                ? cellValue.slice(1, -1).replace(/""/g, '"')
                : cellValue;
            return `<c r="${cellRef}" t="inlineStr"><is><t>${escapeXml(unquoted)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rowNum}">${cellsXml}</row>`;
      })
      .join('\n    ');

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    ${rowsXml}
  </sheetData>
</worksheet>`;

    entries.push({ name: `xl/worksheets/sheet${idx + 1}.xml`, content: sheetXml });
  });

  return buildZipArchive(entries);
}

export function buildMultiPlatformExcelArchive(
  records: BatchExportRecord[],
  selectedProfiles: PlatformProfile[]
): Uint8Array {
  const sheets: ExcelSheetInput[] = selectedProfiles.map((profile) => {
    const rows = records.map((record) => {
      const adapted = resolveAdaptedMetadata(record, profile);
      return formatPlatformCSVRow(record.filename, adapted, profile);
    });
    return {
      name: profile.shortName,
      headers: profile.csvHeaders,
      rows,
    };
  });
  return buildExcelXlsxArchive(sheets);
}

export function buildAllPlatformsZipBundle(
  records: BatchExportRecord[],
  selectedProfiles: PlatformProfile[]
): Uint8Array {
  const entries: ZipEntryInput[] = [];

  for (const profile of selectedProfiles) {
    const items = records.map((record) => ({
      filename: record.filename,
      adapted: resolveAdaptedMetadata(record, profile),
    }));
    const csvContent = buildPlatformBatchCSV(items, profile);
    const statusSuffix = profile.verificationStatus === 'provisional' ? '_provisional' : '';
    entries.push({
      name: `csv/${profile.id}${statusSuffix}_metadata.csv`,
      content: csvContent,
    });
  }

  entries.push({
    name: 'universal_generic_metadata.csv',
    content: buildGenericBatchCSV(records),
  });

  entries.push({
    name: 'universal_metadata_package.json',
    content: buildBatchJSON(records, selectedProfiles),
  });

  entries.push({
    name: 'multi_platform_metadata.xlsx',
    content: buildMultiPlatformExcelArchive(records, selectedProfiles),
  });

  return buildZipArchive(entries);
}
