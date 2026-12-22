import type { AnnexPrint } from "@/modules/attachments";
import type { DailyEvolutionPrint } from "@/modules/daily-evolutions";
import { drawEpicrisis, type EpicrisisPrint } from "@/modules/epicrises";
import type { EvaluationPrint } from "@/modules/evaluations";
import {
  buildMedicalOrderPdfContent,
  drawMedicalOrder,
  type MedicalOrderPdfContent,
} from "@/modules/medical-orders";
import type { TeamMeetingPrint } from "@/modules/team-meetings";
import {
  formatDateTime,
  formatIsoDate,
  getBusinessDate,
} from "@/platform/dates";
import { formatDni } from "@/platform/dni";
import {
  countIndexLinesThatFit,
  createPrintDocument,
  describeGuestFooter,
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
  ensureSpace,
  findContentBoxBelow,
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
import { type AnnexPages, drawAnnexPages, embedPdfAnnexPages } from "./annexes";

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
const WITHOUT_DAILY_EVOLUTIONS_NOTICE = "No hay evoluciones registradas.";
const WITHOUT_CAM_EVALUATION_NOTICE = "No se registró la evaluación CAM.";
const WITHOUT_PHYSICAL_EVALUATION_NOTICE =
  "No se registró la evaluación física de ingreso.";
const WITHOUT_MEDICAL_ORDERS_NOTICE = "No se registró ninguna indicación.";
const WITHOUT_TEAM_MEETINGS_NOTICE = "No hay reuniones de equipo registradas.";
const WITHOUT_EPICRISES_NOTICE = "No se emitió ninguna epicrisis.";
const WITHOUT_ANNEXES_NOTICE = "No hay adjuntos.";
const WITHOUT_PRINTABLE_ANNEXES_NOTICE =
  "Ningún adjunto se puede imprimir. Figuran en el índice con su motivo.";
const EVERY_ATTACHMENT_EXCLUDED_NOTICE =
  "Los adjuntos no se incluyeron en esta impresión.";
const ANNEX_CAPTION_GAP = 8;
const CLINICAL_NOTE_GAP = 9;
const CLINICAL_NOTE_LINE_GAP = 3;
// El encabezado de una evolución o de una reunión no queda solo al pie: se reservan tres renglones.
const CLINICAL_NOTE_HEADING_RESERVE = 44;
const EVALUATION_TITLE_SIZE = 12.5;
const EVALUATION_GAP_BEFORE = 16;
const EVALUATION_RULE_WIDTH = 1.5;
const EVALUATION_RULE_GAP_AFTER = 7;
// El título de una evaluación no queda solo al pie: se reservan su línea y cuatro renglones.
const EVALUATION_HEADING_RESERVE = 90;
const ADMISSION_SUMMARY_TITLE = "Resumen de ingreso";

export const FOLDER_PART_TITLES = {
  admission: "Admisión",
  hospitalization: "Internación",
  evaluations: "Evaluaciones",
  dailyEvolutions: "Evolución diaria",
  medicalOrders: "Indicaciones",
  teamMeetings: "Reunión de equipo",
  annexes: "Anexos",
  epicrises: "Epicrisis",
} as const;

const EVALUATION_TITLES = {
  cam: "Evaluación CAM",
  physical: "Evaluación física de ingreso",
} as const;

const GUEST_STATUS_LABELS = {
  active: "Vigente",
  closed: "Con epicrisis activa",
  annulled: "Anulado",
} as const;

type ClinicalNotePrint = DailyEvolutionPrint | TeamMeetingPrint;

type FolderEvaluation = {
  title: string;
  notice: string | null;
  leadFields: PrintField[];
  sections: PrintSection[];
  recordData: PrintField[];
};

type FolderPartContent = {
  title: string;
  bandText: string | null;
  notice: string | null;
  leadFields: PrintField[];
  sections: PrintSection[];
  evaluations: FolderEvaluation[];
  clinicalNotes: ClinicalNotePrint[];
  recordData: PrintField[];
  closingSections: PrintSection[];
};

function buildPart(
  title: string,
  body: Partial<Omit<FolderPartContent, "title">>,
): FolderPartContent {
  return {
    title,
    bandText: null,
    notice: null,
    leadFields: [],
    sections: [],
    evaluations: [],
    clinicalNotes: [],
    recordData: [],
    closingSections: [],
    ...body,
  };
}

export type ClinicalFolderPdfContent = {
  title: string;
  author: string;
  cover: {
    isGuestAnnulled: boolean;
    fields: PrintField[];
    generatedLine: string;
  };
  parts: FolderPartContent[];
  medicalOrders: MedicalOrderPdfContent[];
  medicalOrdersNotice: FolderPartContent | null;
  teamMeetings: FolderPartContent;
  annexes: AnnexPrint[];
  annexesExclusionNotice: string | null;
  epicrises: EpicrisisPrint[];
  epicrisesNotice: FolderPartContent | null;
  epicrisesExclusionNotice: string | null;
  footer: string;
};

export type ClinicalFolderPdf = {
  pdf: Buffer;
  pageCount: number;
  indexEntries: PrintIndexEntry[];
  includedAttachmentCount: number;
  unprintableAttachmentCount: number;
};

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
    return buildPart(FOLDER_PART_TITLES.admission, {
      notice: WITHOUT_INTERVIEW_NOTICE,
    });
  }
  return buildPart(FOLDER_PART_TITLES.admission, {
    bandText: interview.annulment ? INTERVIEW_ANNULLED_BAND_TEXT : null,
    sections: interview.sections,
    recordData: interview.recordData,
  });
}

// RF-DOC-03: si se excluyeron adjuntos al imprimir, Anexos lo indica con la cantidad.
function describeExcludedAttachments(folder: ClinicalFolder): string | null {
  const count = folder.excludedAttachmentCount;
  if (count === 0) {
    return null;
  }
  if (folder.annexes.length === 0) {
    return EVERY_ATTACHMENT_EXCLUDED_NOTICE;
  }
  return count === 1
    ? "No se incluyó 1 adjunto en esta impresión."
    : `No se incluyeron ${count} adjuntos en esta impresión.`;
}

// RF-DOC-03: si se excluyeron epicrisis anuladas al imprimir, Epicrisis lo indica con la cantidad.
function describeExcludedAnnulledEpicrises(
  folder: ClinicalFolder,
): string | null {
  const count = folder.excludedAnnulledEpicrisisCount;
  if (count === 0) {
    return null;
  }
  return count === 1
    ? "No se incluyó 1 epicrisis anulada en esta impresión."
    : `No se incluyeron ${count} epicrisis anuladas en esta impresión.`;
}

// Cada epicrisis se imprime como su propio documento; sin ninguna o con exclusiones, la parte lo indica.
function buildEpicrisesNotice(
  folder: ClinicalFolder,
  exclusionNotice: string | null,
): FolderPartContent | null {
  if (folder.epicrises.length > 0 && !exclusionNotice) {
    return null;
  }
  return buildPart(FOLDER_PART_TITLES.epicrises, {
    notice: exclusionNotice ?? WITHOUT_EPICRISES_NOTICE,
  });
}

function buildMedicalOrdersNotice(
  folder: ClinicalFolder,
): FolderPartContent | null {
  if (folder.medicalOrders.length > 0) {
    return null;
  }
  return buildPart(FOLDER_PART_TITLES.medicalOrders, {
    notice: WITHOUT_MEDICAL_ORDERS_NOTICE,
  });
}

function buildSummarySubsection(
  title: string,
  evaluation: EvaluationPrint | null,
  withoutEvaluationNotice: string,
): PrintSection {
  return {
    title,
    fields: evaluation?.summaryFields ?? [],
    notice: evaluation ? null : withoutEvaluationNotice,
  };
}

// RF-DOC-03: Internación abre con el número de historia clínica y cierra con el resumen de ingreso.
function buildHospitalizationPart(folder: ClinicalFolder): FolderPartContent {
  return buildPart(FOLDER_PART_TITLES.hospitalization, {
    leadFields: [
      {
        label: "Número de historia clínica",
        value: String(folder.guest.guest.clinicalRecordNumber),
      },
    ],
    sections: folder.guest.sections,
    recordData: folder.guest.recordData,
    closingSections: [
      {
        title: ADMISSION_SUMMARY_TITLE,
        fields: [],
        subsections: [
          buildSummarySubsection(
            EVALUATION_TITLES.physical,
            folder.physicalEvaluation,
            WITHOUT_PHYSICAL_EVALUATION_NOTICE,
          ),
          buildSummarySubsection(
            EVALUATION_TITLES.cam,
            folder.camEvaluation,
            WITHOUT_CAM_EVALUATION_NOTICE,
          ),
        ],
      },
    ],
  });
}

function buildDailyEvolutionsPart(folder: ClinicalFolder): FolderPartContent {
  return buildPart(FOLDER_PART_TITLES.dailyEvolutions, {
    notice:
      folder.dailyEvolutions.length === 0
        ? WITHOUT_DAILY_EVOLUTIONS_NOTICE
        : null,
    clinicalNotes: folder.dailyEvolutions,
  });
}

function buildTeamMeetingsPart(folder: ClinicalFolder): FolderPartContent {
  return buildPart(FOLDER_PART_TITLES.teamMeetings, {
    notice:
      folder.teamMeetings.length === 0 ? WITHOUT_TEAM_MEETINGS_NOTICE : null,
    clinicalNotes: folder.teamMeetings,
  });
}

function buildFolderEvaluation(
  title: string,
  evaluation: EvaluationPrint | null,
  withoutEvaluationNotice: string,
): FolderEvaluation {
  return {
    title,
    notice: evaluation ? null : withoutEvaluationNotice,
    leadFields: evaluation?.leadFields ?? [],
    sections: evaluation?.sections ?? [],
    recordData: evaluation?.recordData ?? [],
  };
}

// RF-DOC-03: la CAM y la evaluación física de ingreso van completas, una debajo de la otra.
function buildEvaluationsPart(folder: ClinicalFolder): FolderPartContent {
  return buildPart(FOLDER_PART_TITLES.evaluations, {
    evaluations: [
      buildFolderEvaluation(
        EVALUATION_TITLES.cam,
        folder.camEvaluation,
        WITHOUT_CAM_EVALUATION_NOTICE,
      ),
      buildFolderEvaluation(
        EVALUATION_TITLES.physical,
        folder.physicalEvaluation,
        WITHOUT_PHYSICAL_EVALUATION_NOTICE,
      ),
    ],
  });
}

export function buildClinicalFolderPdfContent(
  folder: ClinicalFolder,
): ClinicalFolderPdfContent {
  const { guest } = folder.guest;
  const epicrisesExclusionNotice = describeExcludedAnnulledEpicrises(folder);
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
    parts: [
      buildAdmissionPart(folder),
      buildHospitalizationPart(folder),
      buildEvaluationsPart(folder),
      buildDailyEvolutionsPart(folder),
    ],
    medicalOrders: folder.medicalOrders.map(buildMedicalOrderPdfContent),
    medicalOrdersNotice: buildMedicalOrdersNotice(folder),
    teamMeetings: buildTeamMeetingsPart(folder),
    annexes: folder.annexes,
    annexesExclusionNotice: describeExcludedAttachments(folder),
    epicrises: folder.epicrises,
    epicrisesNotice: buildEpicrisesNotice(folder, epicrisesExclusionNotice),
    epicrisesExclusionNotice,
    footer: describeGuestFooter("Carpeta", guest),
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

function drawClinicalNoteSeparator(context: PrintContext): void {
  ensureSpace(context, CLINICAL_NOTE_GAP * 2 + CLINICAL_NOTE_HEADING_RESERVE);
  const y = context.document.y + CLINICAL_NOTE_GAP;
  drawRule(context.document, y);
  context.document.y = y + CLINICAL_NOTE_GAP;
}

function drawSemiBoldLine(
  context: PrintContext,
  text: string,
  style: { size: number; color: string },
): void {
  drawParagraph(context, text, { ...style, font: PRINT_FONTS.semiBold });
  context.document.y += CLINICAL_NOTE_LINE_GAP;
}

// RF-DOC-03 y R-12: una evolución o una reunión anulada queda en su lugar, con quién la anuló, cuándo y por qué.
function drawClinicalNote(
  context: PrintContext,
  note: ClinicalNotePrint,
): void {
  ensureSpace(context, CLINICAL_NOTE_HEADING_RESERVE);
  drawSemiBoldLine(context, note.heading, {
    size: PRINT_TEXT_SIZES.body,
    color: PRINT_COLORS.text,
  });
  if (note.annulmentLine) {
    drawSemiBoldLine(context, note.annulmentLine, {
      size: PRINT_TEXT_SIZES.body,
      color: PRINT_COLORS.annulled,
    });
  }
  drawParagraph(context, note.text, {
    size: PRINT_TEXT_SIZES.body,
    color: PRINT_COLORS.text,
  });
  if (note.modifiedLine) {
    context.document.y += CLINICAL_NOTE_LINE_GAP;
    drawParagraph(context, note.modifiedLine, {
      size: PRINT_TEXT_SIZES.small,
      color: PRINT_COLORS.muted,
    });
  }
  for (const clarification of note.clarifications) {
    context.document.y += CLINICAL_NOTE_GAP;
    ensureSpace(context, CLINICAL_NOTE_HEADING_RESERVE);
    drawSemiBoldLine(context, clarification.heading, {
      size: PRINT_TEXT_SIZES.small,
      color: PRINT_COLORS.muted,
    });
    drawParagraph(context, clarification.text, {
      size: PRINT_TEXT_SIZES.body,
      color: PRINT_COLORS.text,
    });
  }
}

function drawNotice(context: PrintContext, notice: string): void {
  drawParagraph(context, notice, {
    size: PRINT_TEXT_SIZES.body,
    color: PRINT_COLORS.text,
  });
}

function drawEvaluationTitle(
  context: PrintContext,
  title: string,
  isFirst: boolean,
): void {
  const gapBefore = isFirst ? 0 : EVALUATION_GAP_BEFORE;
  ensureSpace(context, gapBefore + EVALUATION_HEADING_RESERVE);
  context.document.y += gapBefore;
  drawSemiBoldLine(context, title, {
    size: EVALUATION_TITLE_SIZE,
    color: PRINT_COLORS.brand,
  });
  drawRule(context.document, context.document.y, {
    color: PRINT_COLORS.brand,
    width: EVALUATION_RULE_WIDTH,
  });
  context.document.y += EVALUATION_RULE_GAP_AFTER;
}

// RF-DOC-03: cada evaluación lleva su título y su entrada en el índice, en la hoja donde empieza.
function drawEvaluation(
  context: PrintContext,
  evaluation: FolderEvaluation,
  isFirst: boolean,
): PrintIndexEntry {
  drawEvaluationTitle(context, evaluation.title, isFirst);
  const pageNumber = currentPageNumber(context.document);
  if (evaluation.notice) {
    drawNotice(context, evaluation.notice);
  }
  drawFields(context, evaluation.leadFields);
  drawSections(context, evaluation.sections);
  if (evaluation.recordData.length > 0) {
    drawRecordData(context, evaluation.recordData);
  }
  return { title: evaluation.title, pageNumber, isNested: true };
}

type DrawnPart = { pageNumber: number; evaluationEntries: PrintIndexEntry[] };

function drawPart(context: PrintContext, part: FolderPartContent): DrawnPart {
  context.drawPageHeader = () => drawPartHeader(context.document, part.title);
  startNewPage(context);
  const pageNumber = currentPageNumber(context.document);
  if (part.bandText) {
    drawAnnulledBand(context, part.bandText);
  }
  if (part.notice) {
    drawNotice(context, part.notice);
  }
  drawFields(context, part.leadFields);
  drawSections(context, part.sections);
  const evaluationEntries = part.evaluations.map((evaluation, position) =>
    drawEvaluation(context, evaluation, position === 0),
  );
  part.clinicalNotes.forEach((note, position) => {
    if (position > 0) {
      drawClinicalNoteSeparator(context);
    }
    drawClinicalNote(context, note);
  });
  if (part.recordData.length > 0) {
    drawRecordData(context, part.recordData);
  }
  drawSections(context, part.closingSections);
  return { pageNumber, evaluationEntries };
}

// RF-DOC-03: la epicrisis conserva su encabezado; el pie lo pone la carpeta.
function drawFolderEpicrisis(
  context: PrintContext,
  epicrisis: EpicrisisPrint,
): number {
  const firstPageNumber = currentPageNumber(context.document) + 1;
  drawEpicrisis(context, epicrisis.content);
  return firstPageNumber;
}

// RF-DOC-03: cada indicación empieza en hoja nueva con su formato; sin ninguna, la parte lo indica.
function drawMedicalOrdersPart(
  context: PrintContext,
  content: ClinicalFolderPdfContent,
): PrintIndexEntry {
  const title = FOLDER_PART_TITLES.medicalOrders;
  if (content.medicalOrdersNotice) {
    return {
      title,
      pageNumber: drawPart(context, content.medicalOrdersNotice).pageNumber,
    };
  }
  const pageNumber = currentPageNumber(context.document) + 1;
  for (const medicalOrder of content.medicalOrders) {
    drawMedicalOrder(context, medicalOrder);
  }
  return { title, pageNumber };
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

// RF-DOC-04: cada hoja de un anexo dice qué archivo es, de dónde viene y quién lo subió.
function drawAnnexHeader(document: PDFKit.PDFDocument, caption: string): void {
  drawPartHeader(document, FOLDER_PART_TITLES.annexes);
  const captionBottom = drawCenteredText(document, caption, document.y, {
    font: PRINT_FONTS.regular,
    size: PRINT_TEXT_SIZES.small,
    color: PRINT_COLORS.muted,
  });
  document.y = captionBottom + ANNEX_CAPTION_GAP;
}

function exclusionIndexEntry(notice: string): PrintIndexEntry {
  return { title: notice, pageNumber: null, isNested: true };
}

// RF-DOC-05: sin hojas para imprimir, la parte Anexos lo indica en una hoja propia.
// RF-DOC-03: si se excluyeron adjuntos, esa hoja abre la parte.
async function drawAnnexesPart(
  context: PrintContext,
  content: ClinicalFolderPdfContent,
): Promise<AnnexPages> {
  const { annexes, annexesExclusionNotice } = content;
  const exclusionPageNumber = annexesExclusionNotice
    ? drawPart(
        context,
        buildPart(FOLDER_PART_TITLES.annexes, {
          notice: annexesExclusionNotice,
        }),
      ).pageNumber
    : null;
  const pages = await drawAnnexPages(context, annexes, {
    startAnnexPage: (caption) => {
      context.drawPageHeader = () => drawAnnexHeader(context.document, caption);
      startNewPage(context);
      return findContentBoxBelow(context.document.y);
    },
    currentPageNumber: () => currentPageNumber(context.document),
  });
  const firstAnnexPage =
    pages.entries.find(({ pageNumber }) => pageNumber !== null)?.pageNumber ??
    null;
  const partPageNumber =
    exclusionPageNumber ??
    firstAnnexPage ??
    drawPart(
      context,
      buildPart(FOLDER_PART_TITLES.annexes, {
        notice:
          annexes.length === 0
            ? WITHOUT_ANNEXES_NOTICE
            : WITHOUT_PRINTABLE_ANNEXES_NOTICE,
      }),
    ).pageNumber;
  return {
    ...pages,
    entries: [
      { title: FOLDER_PART_TITLES.annexes, pageNumber: partPageNumber },
      ...(annexesExclusionNotice
        ? [exclusionIndexEntry(annexesExclusionNotice)]
        : []),
      ...pages.entries,
    ],
  };
}

function drawEpicrisesPart(
  context: PrintContext,
  content: ClinicalFolderPdfContent,
): PrintIndexEntry[] {
  const entries: PrintIndexEntry[] = [];
  if (content.epicrisesNotice) {
    entries.push({
      title: content.epicrisesNotice.title,
      pageNumber: drawPart(context, content.epicrisesNotice).pageNumber,
    });
  }
  if (content.epicrisesExclusionNotice) {
    entries.push(exclusionIndexEntry(content.epicrisesExclusionNotice));
  }
  for (const epicrisis of content.epicrises) {
    entries.push({
      title: epicrisis.indexTitle,
      pageNumber: drawFolderEpicrisis(context, epicrisis),
    });
  }
  return entries;
}

function countPresent(
  ...notices: (string | FolderPartContent | null)[]
): number {
  return notices.filter((notice) => notice !== null).length;
}

function countIndexEntries(content: ClinicalFolderPdfContent): number {
  const medicalOrdersPartEntry = 1;
  const teamMeetingsPartEntry = 1;
  const annexesPartEntry = 1;
  const evaluationEntries = content.parts.reduce(
    (count, part) => count + part.evaluations.length,
    0,
  );
  return (
    content.parts.length +
    evaluationEntries +
    medicalOrdersPartEntry +
    teamMeetingsPartEntry +
    annexesPartEntry +
    content.annexes.length +
    content.epicrises.length +
    countPresent(
      content.annexesExclusionNotice,
      content.epicrisesNotice,
      content.epicrisesExclusionNotice,
    )
  );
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
  const { pdf, drawn } = await renderPrintDocument(document, async () => {
    drawCover(context, content.cover);
    const index = reserveIndexPages(context, countIndexEntries(content));
    const partEntries = content.parts.flatMap((part) => {
      const { pageNumber, evaluationEntries } = drawPart(context, part);
      return [{ title: part.title, pageNumber }, ...evaluationEntries];
    });
    const medicalOrdersEntry = drawMedicalOrdersPart(context, content);
    const teamMeetingsEntry = {
      title: content.teamMeetings.title,
      pageNumber: drawPart(context, content.teamMeetings).pageNumber,
    };
    const annexPages = await drawAnnexesPart(context, content);
    const indexEntries = [
      ...partEntries,
      medicalOrdersEntry,
      teamMeetingsEntry,
      ...annexPages.entries,
      ...drawEpicrisesPart(context, content),
    ];
    fillIndex(document, index, indexEntries);
    drawFooters(document, content.footer);
    return {
      annexPages,
      indexEntries,
      pageCount: document.bufferedPageRange().count,
    };
  });
  const { placements, includedCount, unprintableCount } = drawn.annexPages;
  return {
    pdf: await embedPdfAnnexPages(pdf, placements),
    pageCount: drawn.pageCount,
    indexEntries: drawn.indexEntries,
    includedAttachmentCount: includedCount,
    unprintableAttachmentCount: unprintableCount,
  };
}

export function buildClinicalFolderFileName(folder: ClinicalFolder): string {
  const { guest } = folder.guest;
  const name = toFileNamePart(`${guest.lastName} ${guest.firstName}`);
  const generatedOn = getBusinessDate(folder.generatedAt).replaceAll("-", "");
  return `carpeta-${name}-${generatedOn}.pdf`;
}
