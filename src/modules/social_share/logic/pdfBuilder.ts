/**
 * Pure, zero-dependency PDF 1.4 multi-page generator for full-bleed JPEG slides.
 * Used to export the complete 8-slide AgentWrapped story as a single swipeable
 * LinkedIn Document Carousel PDF or printable deck 100% locally in-browser.
 */

export interface PdfJpegPage {
  readonly jpegBytes: Uint8Array;
  readonly widthPx: number;
  readonly heightPx: number;
  /** Optional vector corner radius in PDF points for true transparent rounded card edges */
  readonly cornerRadiusPt?: number;
}

const textEncoder = new TextEncoder();

function encodeAscii(str: string): Uint8Array {
  return textEncoder.encode(str);
}

/**
 * Decodes a base64 data URL (e.g. `data:image/jpeg;base64,...` or `data:image/png;base64,...`)
 * into raw binary bytes without network or fetch calls.
 */
export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid data URL: missing comma separator');
  }
  const base64 = dataUrl.slice(commaIdx + 1);
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  // Node.js fallback for unit testing
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

/**
 * Builds a valid multi-page PDF 1.4 document embedding each JPEG image at full
 * resolution via native `/Filter /DCTDecode` image XObjects.
 */
export function buildMultiPagePdf(pages: readonly PdfJpegPage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error('Cannot build PDF with zero pages');
  }

  const chunks: Uint8Array[] = [];
  let cursor = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };

  const pushText = (text: string) => {
    pushBytes(encodeAscii(text));
  };

  // PDF 1.4 header + binary comment marker
  pushText('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const totalObjects = 2 + pages.length * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  const beginObj = (objNum: number) => {
    offsets[objNum] = cursor;
    pushText(`${objNum} 0 obj\n`);
  };

  // Obj 1: Catalog
  beginObj(1);
  pushText('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages tree
  const kidRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  beginObj(2);
  pushText(`<< /Type /Pages /Kids [${kidRefs}] /Count ${pages.length} >>\nendobj\n`);

  // Each page uses 3 objects: Page, Content stream, Image XObject
  pages.forEach((page, i) => {
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imageObj = 5 + i * 3;

    // Scale pixels by 0.5pt/px (1080x1350 -> 540x675pt) for crisp 144dpi layout
    const wPt = Number((page.widthPx * 0.5).toFixed(2));
    const hPt = Number((page.heightPx * 0.5).toFixed(2));

    beginObj(pageObj);
    pushText(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im1 ${imageObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    const r = Math.min(page.cornerRadiusPt ?? 0, wPt / 2, hPt / 2);
    let clipCmd = '';
    if (r > 0) {
      const k = Number((r * 0.5522847498).toFixed(2));
      const f = (n: number) => Number(n.toFixed(2));
      clipCmd =
        `${f(r)} 0 m\n` +
        `${f(wPt - r)} 0 l\n` +
        `${f(wPt - r + k)} 0 ${f(wPt)} ${f(r - k)} ${f(wPt)} ${f(r)} c\n` +
        `${f(wPt)} ${f(hPt - r)} l\n` +
        `${f(wPt)} ${f(hPt - r + k)} ${f(wPt - r + k)} ${f(hPt)} ${f(wPt - r)} ${f(hPt)} c\n` +
        `${f(r)} ${f(hPt)} l\n` +
        `${f(r - k)} ${f(hPt)} 0 ${f(hPt - r + k)} 0 ${f(hPt - r)} c\n` +
        `0 ${f(r)} l\n` +
        `0 ${f(r - k)} ${f(r - k)} 0 ${f(r)} 0 c\n` +
        `h W n\n`;
    }

    const drawCmd = `q\n${clipCmd}${wPt} 0 0 ${hPt} 0 0 cm\n/Im1 Do\nQ\n`;
    const drawBytes = encodeAscii(drawCmd);

    beginObj(contentObj);
    pushText(`<< /Length ${drawBytes.length} >>\nstream\n`);
    pushBytes(drawBytes);
    pushText('endstream\nendobj\n');

    beginObj(imageObj);
    pushText(
      `<< /Type /XObject /Subtype /Image /Width ${Math.round(page.widthPx)} /Height ${Math.round(page.heightPx)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushText('\nendstream\nendobj\n');
  });

  // Cross-reference table
  const xrefOffset = cursor;
  pushText(`xref\n0 ${totalObjects + 1}\n`);
  pushText('0000000000 65535 f \n');
  for (let objNum = 1; objNum <= totalObjects; objNum++) {
    const padded = String(offsets[objNum]).padStart(10, '0');
    pushText(`${padded} 00000 n \n`);
  }

  // Trailer
  pushText(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  // Concatenate into single Uint8Array
  const out = new Uint8Array(cursor);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}
