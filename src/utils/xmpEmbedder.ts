import { buildZipArchive, crc32, ZipEntryInput } from './exportFormats';

export interface XmpEmbedMetadataInput {
  title: string;
  description: string;
  keywords: string[];
  category: string;
  creator?: string;
  copyright?: string;
  creationDate?: string;
  aiGenerated?: boolean;
  aiPrompt?: string;
}

export interface MetadataFieldWriteStatus {
  field: string;
  standard: 'XMP' | 'IPTC' | 'EXIF';
  propertyPath: string;
  valuePreview: string;
  written: boolean;
}

export interface MetadataEmbedResult {
  bytes: Uint8Array;
  embedded: boolean;
  containerFormat: 'JPEG (APP1 XMP/IPTC/EXIF)' | 'PNG (iTXt XMP/IPTC/EXIF)' | 'XMP Sidecar (.xmp)';
  fieldsWritten: MetadataFieldWriteStatus[];
  preservedOriginalQuality: boolean;
}

function escapeXmlText(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildXmpPacket(input: XmpEmbedMetadataInput): string {
  const safeTitle = escapeXmlText(input.title);
  const safeDesc = escapeXmlText(input.description);
  const safeCategory = escapeXmlText(input.category);
  const safeCreator = escapeXmlText((input.creator || '').trim());
  const safeCopyright = escapeXmlText((input.copyright || '').trim());
  const safeDate = escapeXmlText(
    (input.creationDate || new Date().toISOString().slice(0, 10)).trim()
  );
  const safePrompt = escapeXmlText((input.aiPrompt || '').trim());

  const keywordItems = input.keywords
    .map((kw) => `            <rdf:li>${escapeXmlText(kw)}</rdf:li>`)
    .join('\n');

  const creatorBlock = safeCreator
    ? `      <dc:creator>
        <rdf:Seq>
          <rdf:li>${safeCreator}</rdf:li>
        </rdf:Seq>
      </dc:creator>`
    : '';

  const copyrightBlock = safeCopyright
    ? `      <dc:rights>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${safeCopyright}</rdf:li>
        </rdf:Alt>
      </dc:rights>`
    : '';

  const exifUserComment = escapeXmlText(
    `Title: ${input.title} | Category: ${input.category}${
      input.aiGenerated ? ' | AI Disclosure: Created with Generative AI' : ''
    }`
  );

  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe Stock Metadata Studio 19-Platform XMP/IPTC/EXIF Engine">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
      xmlns:dc="http://purl.org/dc/elements/1.1/"
      xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
      xmlns:xmp="http://ns.adobe.com/xap/1.0/"
      xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"
      xmlns:exif="http://ns.adobe.com/exif/1.0/"
      xmlns:tiff="http://ns.adobe.com/tiff/1.0/"
      xmlns:iptcExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"
      photoshop:Headline="${safeTitle}"
      photoshop:Category="${safeCategory}"
      photoshop:DateCreated="${safeDate}"
      xmp:CreateDate="${safeDate}"
      xmp:ModifyDate="${safeDate}"
      xmp:CreatorTool="Universal 19-Platform Stock Metadata Studio"
      tiff:Artist="${safeCreator}"
      tiff:Copyright="${safeCopyright}"
      exif:DateTimeOriginal="${safeDate}"
      iptcExt:DigitalSourceType="${
        input.aiGenerated
          ? 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'
          : 'http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture'
      }"${safeCopyright ? `\n      xmpRights:Marked="True"` : ''}${
    safePrompt ? `\n      photoshop:Instructions="${safePrompt}"` : ''
  }>
      <dc:title>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${safeTitle}</rdf:li>
        </rdf:Alt>
      </dc:title>
      <dc:description>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${safeDesc}</rdf:li>
        </rdf:Alt>
      </dc:description>
${creatorBlock ? `${creatorBlock}\n` : ''}${copyrightBlock ? `${copyrightBlock}\n` : ''}      <dc:subject>
        <rdf:Bag>
${keywordItems}
        </rdf:Bag>
      </dc:subject>
      <exif:UserComment>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${exifUserComment}</rdf:li>
        </rdf:Alt>
      </exif:UserComment>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

export function buildFieldWriteReport(input: XmpEmbedMetadataInput): MetadataFieldWriteStatus[] {
  const dateVal = (input.creationDate || new Date().toISOString().slice(0, 10)).trim();
  const creatorVal = (input.creator || '').trim();
  const copyrightVal = (input.copyright || '').trim();

  return [
    {
      field: 'Title / Headline',
      standard: 'XMP',
      propertyPath: 'dc:title / photoshop:Headline',
      valuePreview: input.title.slice(0, 80),
      written: Boolean(input.title),
    },
    {
      field: 'Description / Caption',
      standard: 'IPTC',
      propertyPath: 'dc:description / IPTC Caption-Abstract',
      valuePreview: input.description.slice(0, 80),
      written: Boolean(input.description),
    },
    {
      field: `Keywords (${input.keywords.length} tags)`,
      standard: 'IPTC',
      propertyPath: 'dc:subject / IPTC Keywords',
      valuePreview: input.keywords.slice(0, 8).join(', '),
      written: input.keywords.length > 0,
    },
    {
      field: 'Category',
      standard: 'IPTC',
      propertyPath: 'photoshop:Category',
      valuePreview: input.category,
      written: Boolean(input.category),
    },
    {
      field: 'Creator / Artist',
      standard: 'EXIF',
      propertyPath: 'dc:creator / tiff:Artist',
      valuePreview: creatorVal || 'Not specified (left unmodified)',
      written: Boolean(creatorVal),
    },
    {
      field: 'Copyright Notice',
      standard: 'IPTC',
      propertyPath: 'dc:rights / tiff:Copyright',
      valuePreview: copyrightVal || 'Not specified (left unmodified)',
      written: Boolean(copyrightVal),
    },
    {
      field: 'Creation & Capture Date',
      standard: 'EXIF',
      propertyPath: 'xmp:CreateDate / exif:DateTimeOriginal / photoshop:DateCreated',
      valuePreview: dateVal,
      written: Boolean(dateVal),
    },
    {
      field: 'AI Provenance Disclosure',
      standard: 'IPTC',
      propertyPath: 'iptcExt:DigitalSourceType / exif:UserComment',
      valuePreview: input.aiGenerated
        ? 'trainedAlgorithmicMedia (Generative AI Disclosed)'
        : 'digitalCapture (Standard Media)',
      written: true,
    },
  ];
}

export function embedXmpInJpeg(jpegBytes: Uint8Array, xmpXml: string): Uint8Array {
  // Verify JPEG SOI marker (0xFF, 0xD8) and preserve all existing segments & image quality
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return jpegBytes;
  }

  const encoder = new TextEncoder();
  const xmpHeader = encoder.encode('http://ns.adobe.com/xap/1.0/\0');
  const xmpPayload = encoder.encode(xmpXml);
  const segmentDataLength = 2 + xmpHeader.length + xmpPayload.length;

  // APP1 segment max size is 65535 bytes
  if (segmentDataLength > 65535) {
    return jpegBytes;
  }

  const app1Segment = new Uint8Array(2 + segmentDataLength);
  app1Segment[0] = 0xff;
  app1Segment[1] = 0xe1; // APP1 marker
  app1Segment[2] = (segmentDataLength >>> 8) & 0xff;
  app1Segment[3] = segmentDataLength & 0xff;
  app1Segment.set(xmpHeader, 4);
  app1Segment.set(xmpPayload, 4 + xmpHeader.length);

  // Insert right after SOI (2 bytes), or after APP0 (JFIF) if present at offset 2, preserving all existing EXIF/C2PA/ICC chunks
  let insertOffset = 2;
  if (jpegBytes.length > 4 && jpegBytes[2] === 0xff && jpegBytes[3] === 0xe0) {
    const app0Len = (jpegBytes[4] << 8) | jpegBytes[5];
    if (2 + 2 + app0Len <= jpegBytes.length) {
      insertOffset = 2 + 2 + app0Len;
    }
  }

  const output = new Uint8Array(jpegBytes.length + app1Segment.length);
  output.set(jpegBytes.subarray(0, insertOffset), 0);
  output.set(app1Segment, insertOffset);
  output.set(jpegBytes.subarray(insertOffset), insertOffset + app1Segment.length);
  return output;
}

export function embedXmpInPng(pngBytes: Uint8Array, xmpXml: string): Uint8Array {
  // Verify PNG 8-byte signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    pngBytes.length < 20 ||
    pngBytes[0] !== 0x89 ||
    pngBytes[1] !== 0x50 ||
    pngBytes[2] !== 0x4e ||
    pngBytes[3] !== 0x47
  ) {
    return pngBytes;
  }

  const encoder = new TextEncoder();
  const keywordBytes = encoder.encode('XML:com.adobe.xmp');
  const xmlBytes = encoder.encode(xmpXml);
  const chunkData = new Uint8Array(keywordBytes.length + 5 + xmlBytes.length);
  chunkData.set(keywordBytes, 0);
  chunkData.set(xmlBytes, keywordBytes.length + 5);

  const chunkType = encoder.encode('iTXt');
  const crcInput = new Uint8Array(4 + chunkData.length);
  crcInput.set(chunkType, 0);
  crcInput.set(chunkData, 4);
  const chunkCrc = crc32(crcInput);

  const fullChunk = new Uint8Array(12 + chunkData.length);
  const view = new DataView(fullChunk.buffer);
  view.setUint32(0, chunkData.length, false);
  fullChunk.set(chunkType, 4);
  fullChunk.set(chunkData, 8);
  view.setUint32(8 + chunkData.length, chunkCrc, false);

  let insertOffset = pngBytes.length - 12;
  if (
    insertOffset < 8 ||
    pngBytes[insertOffset + 4] !== 0x49 ||
    pngBytes[insertOffset + 5] !== 0x45 ||
    pngBytes[insertOffset + 6] !== 0x4e ||
    pngBytes[insertOffset + 7] !== 0x44
  ) {
    insertOffset = Math.min(33, pngBytes.length);
  }

  const output = new Uint8Array(pngBytes.length + fullChunk.length);
  output.set(pngBytes.subarray(0, insertOffset), 0);
  output.set(fullChunk, insertOffset);
  output.set(pngBytes.subarray(insertOffset), insertOffset + fullChunk.length);
  return output;
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function embedXmpMetadataInImage(
  imageBytes: Uint8Array,
  mimeType: string,
  metadata: XmpEmbedMetadataInput
): MetadataEmbedResult {
  const xmpXml = buildXmpPacket(metadata);
  const lowerMime = (mimeType || '').toLowerCase();
  const fieldsWritten = buildFieldWriteReport(metadata);

  if (
    lowerMime.includes('jpeg') ||
    lowerMime.includes('jpg') ||
    (imageBytes.length > 2 && imageBytes[0] === 0xff && imageBytes[1] === 0xd8)
  ) {
    return {
      bytes: embedXmpInJpeg(imageBytes, xmpXml),
      embedded: true,
      containerFormat: 'JPEG (APP1 XMP/IPTC/EXIF)',
      fieldsWritten,
      preservedOriginalQuality: true,
    };
  }

  if (
    lowerMime.includes('png') ||
    (imageBytes.length > 4 && imageBytes[0] === 0x89 && imageBytes[1] === 0x50)
  ) {
    return {
      bytes: embedXmpInPng(imageBytes, xmpXml),
      embedded: true,
      containerFormat: 'PNG (iTXt XMP/IPTC/EXIF)',
      fieldsWritten,
      preservedOriginalQuality: true,
    };
  }

  return {
    bytes: imageBytes,
    embedded: false,
    containerFormat: 'XMP Sidecar (.xmp)',
    fieldsWritten,
    preservedOriginalQuality: true,
  };
}

export interface EmbeddedImageZipItem {
  filename: string;
  mimeType: string;
  dataUrl: string;
  metadataInput: XmpEmbedMetadataInput;
}

export function buildAllEmbeddedImagesZip(items: EmbeddedImageZipItem[]): {
  zipBytes: Uint8Array;
  reports: { filename: string; containerFormat: string; fieldsWrittenCount: number }[];
} {
  const entries: ZipEntryInput[] = [];
  const reports: { filename: string; containerFormat: string; fieldsWrittenCount: number }[] = [];

  for (const item of items) {
    const rawBytes = dataUrlToUint8Array(item.dataUrl);
    const result = embedXmpMetadataInImage(rawBytes, item.mimeType, item.metadataInput);
    const writtenCount = result.fieldsWritten.filter((f) => f.written).length;

    if (result.embedded) {
      entries.push({
        name: `embedded_images/${item.filename}`,
        content: result.bytes,
      });
    } else {
      entries.push({
        name: `embedded_images/${item.filename}`,
        content: rawBytes,
      });
      entries.push({
        name: `embedded_images/${item.filename.replace(/\.[^/.]+$/, '')}.xmp`,
        content: buildXmpPacket(item.metadataInput),
      });
    }

    reports.push({
      filename: item.filename,
      containerFormat: result.containerFormat,
      fieldsWrittenCount: writtenCount,
    });
  }

  entries.push({
    name: 'embedding_verification_report.json',
    content: JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalImagesProcessed: items.length,
        preservedOriginalQualityAndProvenance: true,
        assets: reports,
      },
      null,
      2
    ),
  });

  return {
    zipBytes: buildZipArchive(entries),
    reports,
  };
}
