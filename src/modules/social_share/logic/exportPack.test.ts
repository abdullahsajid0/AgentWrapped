import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMultiPagePdf, dataUrlToUint8Array } from './pdfBuilder';
import { buildZipArchive, computeCrc32 } from './zipBuilder';

test('buildMultiPagePdf generates a valid 8-page PDF 1.4 with accurate xref offsets', () => {
  // Minimal valid JPEG SOI..EOI bytes for binary embedding verification
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pages = Array.from({ length: 8 }, () => ({
    jpegBytes: fakeJpeg,
    widthPx: 1080,
    heightPx: 1350,
  }));

  const pdfBytes = buildMultiPagePdf(pages);
  const pdfText = Buffer.from(pdfBytes).toString('latin1');

  assert.ok(pdfText.startsWith('%PDF-1.4\n'), 'must start with PDF 1.4 header');
  assert.ok(pdfText.includes('/Count 8'), 'must report 8 pages in Pages catalog');
  assert.ok(pdfText.includes('/MediaBox [0 0 540 675]'), 'must scale 1080x1350 cleanly to 540x675pt');
  assert.ok(pdfText.includes('/Filter /DCTDecode'), 'must use native JPEG DCTDecode filter');
  assert.ok(pdfText.trimEnd().endsWith('%%EOF'), 'must end with %%EOF marker');

  // Verify xref table byte offsets actually point to each "N 0 obj"
  const startXrefMatch = pdfText.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch, 'must contain startxref byte offset');
  const xrefPos = Number(startXrefMatch[1]);
  assert.equal(pdfText.slice(xrefPos, xrefPos + 4), 'xref');

  const objOffsetMatches = [...pdfText.slice(xrefPos).matchAll(/(\d{10}) 00000 n /g)];
  assert.equal(objOffsetMatches.length, 2 + 8 * 3, 'must list all 26 PDF objects in xref');
  objOffsetMatches.forEach((m, idx) => {
    const objNum = idx + 1;
    const byteOffset = Number(m[1]);
    assert.ok(
      pdfText.slice(byteOffset, byteOffset + 12).startsWith(`${objNum} 0 obj`),
      `xref offset for object ${objNum} must point directly to "${objNum} 0 obj"`
    );
  });
});

test('dataUrlToUint8Array decodes base64 data URLs cleanly', () => {
  const bytes = dataUrlToUint8Array('data:image/png;base64,SGVsbG8=');
  assert.equal(Buffer.from(bytes).toString('utf8'), 'Hello');
});

test('buildZipArchive produces valid PKZIP headers, CRC32 checksums, and EOCD', () => {
  const slide1 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
  const slide2 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x03, 0x04]);

  assert.equal(computeCrc32(Buffer.from('123456789')), 0xcbf43926);

  const zip = buildZipArchive([
    { name: '01-scale.png', bytes: slide1 },
    { name: '02-agents.png', bytes: slide2 },
  ]);

  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // Local file header signature PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of Central Directory signature PK\x05\x06 at tail - 22
  assert.equal(view.getUint32(zip.length - 22, true), 0x06054b50);
  // Total entries in EOCD = 2
  assert.equal(view.getUint16(zip.length - 12, true), 2);
});
