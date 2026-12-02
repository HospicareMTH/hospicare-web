import { randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";

import { degrees, PDFDocument } from "pdf-lib";

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PNG_HEADER_LENGTH = 13;
const PNG_BIT_DEPTH = 8;
const PNG_RGB_COLOR_TYPE = 2;
const PNG_BYTES_PER_PIXEL = 3;
const PNG_NO_FILTER = 0;
const UINT32_LENGTH = 4;
const FICTITIOUS_PAGE_SIZE: [number, number] = [300, 400];
const FICTITIOUS_DRAWING_OPERATION = "0 0 m 1 1 l S\n";

function buildPngChunk(type: string, data: Buffer): Buffer {
  const typeAndData = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(UINT32_LENGTH);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(UINT32_LENGTH);
  checksum.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([length, typeAndData, checksum]);
}

// Ruido sin comprimir: el archivo pesa casi lo mismo que sus píxeles.
export function buildFictitiousPng(width: number, height: number): Buffer {
  const header = Buffer.alloc(PNG_HEADER_LENGTH);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, UINT32_LENGTH);
  header[8] = PNG_BIT_DEPTH;
  header[9] = PNG_RGB_COLOR_TYPE;
  const rowLength = width * PNG_BYTES_PER_PIXEL + 1;
  const rows = randomBytes(rowLength * height);
  for (let row = 0; row < height; row += 1) {
    rows[row * rowLength] = PNG_NO_FILTER;
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    buildPngChunk("IHDR", header),
    buildPngChunk("IDAT", deflateSync(rows, { level: 0 })),
    buildPngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function buildFictitiousPdf({
  pageCount,
  rotation = 0,
  extraContentBytesPerPage = 0,
}: {
  pageCount: number;
  rotation?: number;
  extraContentBytesPerPage?: number;
}): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (let position = 1; position <= pageCount; position += 1) {
    const page = document.addPage(FICTITIOUS_PAGE_SIZE);
    page.setRotation(degrees(rotation));
    page.drawText(`Hoja ficticia ${position}`, { x: 20, y: 360, size: 18 });
    if (extraContentBytesPerPage > 0) {
      const operations = FICTITIOUS_DRAWING_OPERATION.repeat(
        Math.ceil(
          extraContentBytesPerPage / FICTITIOUS_DRAWING_OPERATION.length,
        ),
      );
      page.node.addContentStream(
        document.context.register(document.context.stream(operations)),
      );
    }
  }
  return document.save({ useObjectStreams: false });
}

// pdf-lib no cifra: alcanza con declarar el cifrado para que el PDF figure como protegido.
export async function buildProtectedPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.addPage(FICTITIOUS_PAGE_SIZE);
  document.context.trailerInfo.Encrypt = document.context.register(
    document.context.obj({ Filter: "Standard" }),
  );
  return document.save({ useObjectStreams: false });
}

export const DAMAGED_FILE_BYTES = new TextEncoder().encode(
  "Este contenido ficticio no es un PDF ni una imagen.",
);
