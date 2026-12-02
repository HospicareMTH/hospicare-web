import {
  degrees,
  PDFDocument,
  type PDFPage,
  type PDFPageDrawPageOptions,
} from "pdf-lib";

import type { AnnexPrint } from "@/modules/attachments";
import {
  drawParagraph,
  PRINT_COLORS,
  PRINT_PAGE_HEIGHT,
  PRINT_TEXT_SIZES,
  type PrintBox,
  type PrintContext,
  type PrintIndexEntry,
} from "@/platform/print-document";

export const UNPRINTABLE_ANNEX_REASONS = {
  word: "No se imprime: es un archivo de Word",
  excel: "No se imprime: es un archivo de Excel",
  protectedPdf: "No se imprime: es un PDF protegido",
  damagedPdf: "No se imprime: el PDF está dañado",
  damagedImage: "No se imprime: la imagen está dañada",
  unavailable: "No se imprime: el archivo no está disponible",
} as const;

const DAMAGED_IMAGE_NOTICE = "No se pudo incluir la imagen: está dañada.";
const FULL_TURN_DEGREES = 360;

type LoadedAnnex =
  | { kind: "image"; bytes: Buffer }
  | { kind: "pdf"; source: PDFDocument }
  | { kind: "unprintable"; reason: string };

// RF-DOC-05: dónde va cada hoja de un PDF adjunto dentro de la carpeta.
export type PdfPagePlacement = {
  pageIndex: number;
  sourcePage: PDFPage;
  box: PrintBox;
};

export type AnnexPages = {
  entries: PrintIndexEntry[];
  placements: PdfPagePlacement[];
  includedCount: number;
  unprintableCount: number;
};

export type AnnexPageDrawer = {
  // Abre una hoja de anexo y devuelve el lugar que queda para el contenido.
  startAnnexPage: (caption: string) => PrintBox;
  currentPageNumber: () => number;
};

function unprintable(reason: string): LoadedAnnex {
  return { kind: "unprintable", reason };
}

async function parsePdf(bytes: Uint8Array): Promise<PDFDocument | null> {
  try {
    return await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
  } catch {
    return null;
  }
}

async function loadPdf(bytes: Uint8Array): Promise<LoadedAnnex> {
  const source = await parsePdf(bytes);
  if (!source || source.getPageCount() === 0) {
    return unprintable(UNPRINTABLE_ANNEX_REASONS.damagedPdf);
  }
  if (source.isEncrypted) {
    return unprintable(UNPRINTABLE_ANNEX_REASONS.protectedPdf);
  }
  return { kind: "pdf", source };
}

// RF-DOC-05: un adjunto que no se puede leer figura en el índice y no impide generar la carpeta.
async function loadAnnex(annex: AnnexPrint): Promise<LoadedAnnex> {
  if (annex.kind === "word") {
    return unprintable(UNPRINTABLE_ANNEX_REASONS.word);
  }
  if (annex.kind === "excel") {
    return unprintable(UNPRINTABLE_ANNEX_REASONS.excel);
  }
  let bytes: Uint8Array;
  try {
    bytes = await annex.readFile();
  } catch {
    return unprintable(UNPRINTABLE_ANNEX_REASONS.unavailable);
  }
  if (annex.kind === "pdf") {
    return loadPdf(bytes);
  }
  return {
    kind: "image",
    bytes: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength),
  };
}

function isReadableImage(document: PDFKit.PDFDocument, bytes: Buffer): boolean {
  try {
    document.openImage(bytes);
    return true;
  } catch {
    return false;
  }
}

// Las imágenes se achican si no entran, pero no se agrandan.
function drawImageAnnex(
  context: PrintContext,
  annex: AnnexPrint,
  bytes: Buffer,
  drawer: AnnexPageDrawer,
): boolean {
  const box = drawer.startAnnexPage(annex.caption);
  try {
    context.document.image(bytes, box.x, box.y, {
      scaleDown: [box.width, box.height],
      align: "center",
      valign: "center",
    });
    return true;
  } catch {
    drawParagraph(context, DAMAGED_IMAGE_NOTICE, {
      size: PRINT_TEXT_SIZES.body,
      color: PRINT_COLORS.annulled,
    });
    return false;
  }
}

function reservePdfAnnexPages(
  annex: AnnexPrint,
  source: PDFDocument,
  drawer: AnnexPageDrawer,
): PdfPagePlacement[] {
  const pageCount = source.getPageCount();
  return source.getPages().map((sourcePage, position) => {
    const box = drawer.startAnnexPage(
      `${annex.caption} · Hoja ${position + 1} de ${pageCount}`,
    );
    return { pageIndex: drawer.currentPageNumber() - 1, sourcePage, box };
  });
}

function unprintableEntry(annex: AnnexPrint, reason: string): PrintIndexEntry {
  return {
    title: `${annex.fileName} · ${reason}`,
    pageNumber: null,
    isNested: true,
  };
}

// RF-DOC-05: imágenes en hoja propia y PDF hoja por hoja; se leen de a uno.
export async function drawAnnexPages(
  context: PrintContext,
  annexes: readonly AnnexPrint[],
  drawer: AnnexPageDrawer,
): Promise<AnnexPages> {
  const pages: AnnexPages = {
    entries: [],
    placements: [],
    includedCount: 0,
    unprintableCount: 0,
  };
  for (const annex of annexes) {
    const loaded = await loadAnnex(annex);
    const firstPageNumber = drawer.currentPageNumber() + 1;
    let reason: string | null = null;
    if (loaded.kind === "unprintable") {
      reason = loaded.reason;
    } else if (loaded.kind === "pdf") {
      pages.placements.push(
        ...reservePdfAnnexPages(annex, loaded.source, drawer),
      );
    } else if (
      !isReadableImage(context.document, loaded.bytes) ||
      !drawImageAnnex(context, annex, loaded.bytes, drawer)
    ) {
      reason = UNPRINTABLE_ANNEX_REASONS.damagedImage;
    }
    if (reason) {
      pages.unprintableCount += 1;
      pages.entries.push(unprintableEntry(annex, reason));
      continue;
    }
    pages.includedCount += 1;
    pages.entries.push({
      title: annex.fileName,
      pageNumber: firstPageNumber,
      isNested: true,
    });
  }
  return pages;
}

function normalizeRotation(angle: number): number {
  return ((angle % FULL_TURN_DEGREES) + FULL_TURN_DEGREES) % FULL_TURN_DEGREES;
}

// La hoja se ve como en cualquier visor: se respeta su giro y se ajusta al lugar, centrada.
export function placeRotatedPage(
  size: { width: number; height: number },
  rotationDegrees: number,
  box: PrintBox,
): PDFPageDrawPageOptions {
  const rotation = normalizeRotation(rotationDegrees);
  const isSideways = rotation === 90 || rotation === 270;
  const shownWidth = isSideways ? size.height : size.width;
  const shownHeight = isSideways ? size.width : size.height;
  const scale = Math.min(box.width / shownWidth, box.height / shownHeight);
  const left = box.x + (box.width - shownWidth * scale) / 2;
  const bottom =
    PRINT_PAGE_HEIGHT -
    (box.y + box.height) +
    (box.height - shownHeight * scale) / 2;
  const origins: Record<number, { x: number; y: number }> = {
    0: { x: left, y: bottom },
    90: { x: left, y: bottom + size.width * scale },
    180: { x: left + size.width * scale, y: bottom + size.height * scale },
    270: { x: left + size.height * scale, y: bottom },
  };
  const origin = origins[rotation] ?? { x: left, y: bottom };
  return {
    ...origin,
    xScale: scale,
    yScale: scale,
    rotate: degrees(-rotation),
  };
}

// RF-DOC-04: cada hoja del PDF adjunto entra en su hoja reservada, que ya tiene encabezado y pie.
export async function embedPdfAnnexPages(
  folderPdf: Buffer,
  placements: readonly PdfPagePlacement[],
): Promise<Buffer> {
  if (placements.length === 0) {
    return folderPdf;
  }
  const folder = await PDFDocument.load(folderPdf, { updateMetadata: false });
  for (const { pageIndex, sourcePage, box } of placements) {
    const cropBox = sourcePage.getCropBox();
    const embeddedPage = await folder.embedPage(sourcePage, {
      left: cropBox.x,
      bottom: cropBox.y,
      right: cropBox.x + cropBox.width,
      top: cropBox.y + cropBox.height,
    });
    folder
      .getPage(pageIndex)
      .drawPage(
        embeddedPage,
        placeRotatedPage(cropBox, sourcePage.getRotation().angle, box),
      );
  }
  const saved = await folder.save();
  return Buffer.from(saved.buffer, saved.byteOffset, saved.byteLength);
}
