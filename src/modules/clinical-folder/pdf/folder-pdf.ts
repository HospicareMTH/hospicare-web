import {
  formatDateTime,
  formatIsoDate,
  getBusinessDate,
} from "@/platform/dates";
import { formatDni } from "@/platform/dni";
import {
  countIndexLinesThatFit,
  createPrintDocument,
  drawBand,
  drawCenteredText,
  drawFields,
  drawFooters,
  drawHeaderLogo,
  drawIndexLine,
  drawParagraph,
  drawRecordData,
  drawRule,
  drawSections,
  drawWatermark,
  PRINT_COLORS,
  PRINT_FONTS,
  PRINT_TEXT_SIZES,
  type PrintContext,
  type PrintField,
  type PrintIndexEntry,
  type PrintSection,
  renderPrintDocument,
  startNewPage,
  toFileNamePart,
} from "@/platform/print-document";

import type { ClinicalFolder } from "../service";

const COVER_LOGO_WIDTH = 170;
const PART_LOGO_WIDTH = 110;
const PART_TITLE_SIZE = 13;
const DOCUMENT_TITLE = "CARPETA DEL HUÉSPED";
const DOCUMENT_SUBJECT = "Carpeta del huésped";
const INDEX_TITLE = "Índice";
const GUEST_ANNULLED_BAND_TEXT = "HUÉSPED ANULADO";
const INTERVIEW_ANNULLED_BAND_TEXT = "ENTREVISTA ANULADA";
const WITHOUT_INTERVIEW_NOTICE =
  "Este huésped se registró sin entrevista de admisión.";

export const FOLDER_PART_TITLES = {
  admission: "Admisión",
  hospitalization: "Internación",
} as const;

const GUEST_STATUS_LABELS = {
  active: "Vigente",
  closed: "Con epicrisis activa",
  annulled: "Anulado",
} as const;

type FolderPartContent = {
  title: string;
  bandText: string | null;
  notice: string | null;
  sections: PrintSection[];
  recordData: PrintField[];
};

export type ClinicalFolderPdfContent = {
  title: string;
  author: string;
  cover: {
    isGuestAnnulled: boolean;
    fields: PrintField[];
    generatedLine: string;
  };
  parts: FolderPartContent[];
  footer: string;
};

export type ClinicalFolderPdf = { pdf: Buffer; pageCount: number };

type ReservedIndex = {
  firstPageIndex: number;
  top: number;
  linesPerPage: number;
  pageCount: number;
};

function describeGuestStatus(folder: ClinicalFolder): string {
  const { guest } = folder.guest;
  if (guest.annulment) {
    return GUEST_STATUS_LABELS.annulled;
  }
  return guest.isClosed
    ? GUEST_STATUS_LABELS.closed
    : GUEST_STATUS_LABELS.active;
}

// RF-DOC-03 y R-21: sin entrevista lo indica; una entrevista anulada se imprime marcada.
function buildAdmissionPart(folder: ClinicalFolder): FolderPartContent {
  const { interview } = folder;
  if (!interview) {
    return {
      title: FOLDER_PART_TITLES.admission,
      bandText: null,
      notice: WITHOUT_INTERVIEW_NOTICE,
      sections: [],
      recordData: [],
    };
  }
  return {
    title: FOLDER_PART_TITLES.admission,
    bandText: interview.annulment ? INTERVIEW_ANNULLED_BAND_TEXT : null,
    notice: null,
    sections: interview.sections,
    recordData: interview.recordData,
  };
}

function buildHospitalizationPart(folder: ClinicalFolder): FolderPartContent {
  return {
    title: FOLDER_PART_TITLES.hospitalization,
    bandText: null,
    notice: null,
    sections: folder.guest.sections,
    recordData: folder.guest.recordData,
  };
}

export function buildClinicalFolderPdfContent(
  folder: ClinicalFolder,
): ClinicalFolderPdfContent {
  const { guest } = folder.guest;
  return {
    title: `Carpeta de ${guest.fullName}`,
    author: folder.generatedByName,
    cover: {
      isGuestAnnulled: guest.annulment !== null,
      fields: [
        { label: "Huésped", value: guest.fullName, isWide: true },
        { label: "DNI", value: formatDni(guest.dni) },
        {
          label: "Número de historia clínica",
          value: String(guest.clinicalRecordNumber),
        },
        {
          label: "Fecha de internación",
          value: formatIsoDate(guest.hospitalizationDate),
        },
        { label: "Estado", value: describeGuestStatus(folder) },
      ],
      generatedLine: `Generada el ${formatDateTime(folder.generatedAt)} por ${folder.generatedByName}`,
    },
    parts: [buildAdmissionPart(folder), buildHospitalizationPart(folder)],
    footer: `Carpeta de ${guest.fullName}, DNI ${formatDni(guest.dni)}`,
  };
}

function drawCoverHeader(document: PDFKit.PDFDocument): void {
  drawWatermark(document);
  const y = drawHeaderLogo(document, COVER_LOGO_WIDTH) + 14;
  const titleBottom = drawCenteredText(document, DOCUMENT_TITLE, y, {
    font: PRINT_FONTS.semiBold,
    size: PRINT_TEXT_SIZES.documentTitle,
    color: PRINT_COLORS.brand,
    characterSpacing: 3,
  });
  drawRule(document, titleBottom + 2, { color: PRINT_COLORS.brand, width: 1 });
  document.y = titleBottom + 16;
}

// Cada hoja de una parte repite el logo y el nombre de la parte.
function drawPartHeader(document: PDFKit.PDFDocument, title: string): void {
  drawWatermark(document);
  const y = drawHeaderLogo(document, PART_LOGO_WIDTH) + 6;
  const titleBottom = drawCenteredText(
    document,
    title.toLocaleUpperCase("es-AR"),
    y,
    {
      font: PRINT_FONTS.semiBold,
      size: PART_TITLE_SIZE,
      color: PRINT_COLORS.brand,
      characterSpacing: 2,
    },
  );
  drawRule(document, titleBottom + 2, { color: PRINT_COLORS.brand, width: 1 });
  document.y = titleBottom + 12;
}

function currentPageNumber(document: PDFKit.PDFDocument): number {
  const range = document.bufferedPageRange();
  return range.start + range.count;
}

function drawAnnulledBand(context: PrintContext, text: string): void {
  const bottom = drawBand(context.document, text, context.document.y, {
    background: PRINT_COLORS.annulled,
    text: PRINT_COLORS.onAnnulled,
  });
  context.document.y = bottom + 10;
}

function drawCover(
  context: PrintContext,
  cover: ClinicalFolderPdfContent["cover"],
): void {
  context.drawPageHeader = () => drawCoverHeader(context.document);
  startNewPage(context);
  if (cover.isGuestAnnulled) {
    drawAnnulledBand(context, GUEST_ANNULLED_BAND_TEXT);
  }
  drawFields(context, cover.fields);
  drawCenteredText(
    context.document,
    cover.generatedLine,
    context.document.y + 10,
    {
      font: PRINT_FONTS.regular,
      size: PRINT_TEXT_SIZES.small,
      color: PRINT_COLORS.muted,
    },
  );
}

// El índice va antes de las partes: se reservan sus hojas y se completa al final.
function reserveIndexPages(
  context: PrintContext,
  entryCount: number,
): ReservedIndex {
  context.drawPageHeader = () => drawPartHeader(context.document, INDEX_TITLE);
  startNewPage(context);
  const firstPageIndex = currentPageNumber(context.document) - 1;
  const top = context.document.y;
  const linesPerPage = countIndexLinesThatFit(top);
  const pageCount = Math.max(1, Math.ceil(entryCount / linesPerPage));
  for (let page = 1; page < pageCount; page += 1) {
    startNewPage(context);
  }
  return { firstPageIndex, top, linesPerPage, pageCount };
}

function drawPart(context: PrintContext, part: FolderPartContent): number {
  context.drawPageHeader = () => drawPartHeader(context.document, part.title);
  startNewPage(context);
  const firstPageNumber = currentPageNumber(context.document);
  if (part.bandText) {
    drawAnnulledBand(context, part.bandText);
  }
  if (part.notice) {
    drawParagraph(context, part.notice, {
      size: PRINT_TEXT_SIZES.body,
      color: PRINT_COLORS.text,
    });
  }
  drawSections(context, part.sections);
  if (part.recordData.length > 0) {
    drawRecordData(context, part.recordData);
  }
  return firstPageNumber;
}

function fillIndex(
  document: PDFKit.PDFDocument,
  index: ReservedIndex,
  entries: readonly PrintIndexEntry[],
): void {
  for (let page = 0; page < index.pageCount; page += 1) {
    document.switchToPage(index.firstPageIndex + page);
    let y = index.top;
    const pageEntries = entries.slice(
      page * index.linesPerPage,
      (page + 1) * index.linesPerPage,
    );
    for (const entry of pageEntries) {
      y = drawIndexLine(document, entry, y);
    }
  }
}

// RF-DOC-03 y RF-DOC-04: portada, índice y cada parte en hoja nueva, todas identificadas.
export async function renderClinicalFolderPdf(
  folder: ClinicalFolder,
): Promise<ClinicalFolderPdf> {
  const content = buildClinicalFolderPdfContent(folder);
  const document = createPrintDocument({
    title: content.title,
    author: content.author,
    subject: DOCUMENT_SUBJECT,
  });
  const context: PrintContext = {
    document,
    drawPageHeader: () => drawCoverHeader(document),
  };
  let pageCount = 0;
  const pdf = await renderPrintDocument(document, () => {
    drawCover(context, content.cover);
    const index = reserveIndexPages(context, content.parts.length);
    const entries = content.parts.map((part) => ({
      title: part.title,
      pageNumber: drawPart(context, part),
    }));
    fillIndex(document, index, entries);
    drawFooters(document, content.footer);
    pageCount = document.bufferedPageRange().count;
  });
  return { pdf, pageCount };
}

export function buildClinicalFolderFileName(folder: ClinicalFolder): string {
  const { guest } = folder.guest;
  const name = toFileNamePart(`${guest.lastName} ${guest.firstName}`);
  const generatedOn = getBusinessDate(folder.generatedAt).replaceAll("-", "");
  return `carpeta-${name}-${generatedOn}.pdf`;
}
