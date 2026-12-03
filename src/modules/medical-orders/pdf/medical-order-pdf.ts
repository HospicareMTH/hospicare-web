import { describeRecordAuthor } from "@/components/shared/record-author";
import { formatDateTime, getBusinessDate } from "@/platform/dates";
import { formatDni } from "@/platform/dni";
import {
  createPrintDocument,
  describeGuestFooter,
  drawBand,
  drawCenteredText,
  drawFields,
  drawFooters,
  drawHeaderLogo,
  drawParagraph,
  drawRecordData,
  drawRule,
  drawSectionTitle,
  drawSignature,
  drawWatermark,
  PRINT_COLORS,
  PRINT_FONTS,
  PRINT_TEXT_SIZES,
  type PrintContext,
  type PrintField,
  renderPrintDocument,
  startNewPage,
  toFileNamePart,
} from "@/platform/print-document";

import { MEDICAL_ORDER_CLARIFICATION_LABEL } from "../schemas";
import type { MedicalOrderDocument } from "../service";

const HEADER_LOGO_WIDTH = 150;
const DOCUMENT_TITLE = "INDICACIONES MÉDICAS";
const ANNULLED_BAND_TEXT = "ANULADA";
const BLANK_LICENSE_LINE = "Matrícula: ______________________";
const TEXT_SECTION_TITLE = "Indicación";
const CLARIFICATIONS_SECTION_TITLE = "Notas aclaratorias";
const CLARIFICATION_GAP = 8;
const CLARIFICATION_HEADING_GAP = 2;
const FOOTER_DOCUMENT_NAME = "Indicación";

export type MedicalOrderPdfClarification = { heading: string; text: string };

export type MedicalOrderPdfContent = {
  title: string;
  author: string;
  registeredLine: string;
  isAnnulled: boolean;
  guestFields: PrintField[];
  text: string;
  clarifications: MedicalOrderPdfClarification[];
  signatureLines: string[];
  recordData: PrintField[];
  footer: string;
};

// RF-DOC-07: firma a mano sobre la línea, con aclaración y matrícula; sin matrícula queda en blanco.
function buildSignatureLines(medicalOrder: MedicalOrderDocument): string[] {
  return [
    medicalOrder.signerName,
    medicalOrder.signerLicenseNumber
      ? `Matrícula ${medicalOrder.signerLicenseNumber}`
      : BLANK_LICENSE_LINE,
  ];
}

function describeAnnulment(
  annulment: NonNullable<MedicalOrderDocument["annulment"]>,
): string {
  const responsible = annulment.responsibleLabel
    ? ` por ${annulment.responsibleLabel}`
    : "";
  return `${formatDateTime(annulment.occurredAt)}${responsible}. Motivo: ${annulment.reason}`;
}

function buildRecordData(medicalOrder: MedicalOrderDocument): PrintField[] {
  const fields: PrintField[] = [
    {
      label: "Registrada",
      value: `${formatDateTime(medicalOrder.registeredAt)} por ${medicalOrder.signerName} · ${medicalOrder.signature}`,
      isWide: true,
    },
    {
      label: "Límite para modificarla o anularla",
      value: formatDateTime(medicalOrder.editableUntil),
    },
  ];
  if (
    medicalOrder.updatedAt.getTime() !== medicalOrder.registeredAt.getTime()
  ) {
    fields.push({
      label: "Última modificación",
      value: formatDateTime(medicalOrder.updatedAt),
    });
  }
  if (medicalOrder.annulment) {
    fields.push({
      label: "Anulada",
      value: describeAnnulment(medicalOrder.annulment),
      isWide: true,
    });
  }
  return fields;
}

export function buildMedicalOrderPdfContent(
  medicalOrder: MedicalOrderDocument,
): MedicalOrderPdfContent {
  const { guest } = medicalOrder;
  const registeredAt = formatDateTime(medicalOrder.registeredAt);
  return {
    title: `Indicaciones médicas de ${guest.fullName}`,
    author: medicalOrder.signerName,
    registeredLine: `Documento médico-legal · Registrada el ${registeredAt}`,
    isAnnulled: medicalOrder.annulment !== null,
    guestFields: [
      { label: "Huésped", value: guest.fullName, isWide: true },
      {
        label: "Número de historia clínica",
        value: String(guest.clinicalRecordNumber),
      },
      { label: "DNI", value: formatDni(guest.dni) },
      { label: "Fecha y hora de registro", value: registeredAt },
    ],
    text: medicalOrder.text,
    clarifications: medicalOrder.clarifications.map((clarification) => ({
      heading: `${MEDICAL_ORDER_CLARIFICATION_LABEL} · ${formatDateTime(clarification.createdAt)} · ${describeRecordAuthor(clarification.authorName)} · ${clarification.signature}`,
      text: clarification.text,
    })),
    signatureLines: buildSignatureLines(medicalOrder),
    recordData: buildRecordData(medicalOrder),
    footer: describeGuestFooter(FOOTER_DOCUMENT_NAME, guest),
  };
}

function drawPageHeader(
  document: PDFKit.PDFDocument,
  content: MedicalOrderPdfContent,
): void {
  drawWatermark(document);
  let y = drawHeaderLogo(document, HEADER_LOGO_WIDTH) + 6;
  y = drawCenteredText(document, DOCUMENT_TITLE, y, {
    font: PRINT_FONTS.semiBold,
    size: PRINT_TEXT_SIZES.documentTitle,
    color: PRINT_COLORS.brand,
    characterSpacing: 3,
  });
  drawRule(document, y + 2, { color: PRINT_COLORS.brand, width: 1 });
  y = drawCenteredText(document, content.registeredLine, y + 6, {
    font: PRINT_FONTS.regular,
    size: PRINT_TEXT_SIZES.small,
    color: PRINT_COLORS.muted,
  });
  // RF-DOC-07: una indicación anulada lo muestra en cada hoja.
  if (content.isAnnulled) {
    y = drawBand(document, ANNULLED_BAND_TEXT, y + 6, {
      background: PRINT_COLORS.annulled,
      text: PRINT_COLORS.onAnnulled,
    });
  }
  document.y = y + 12;
}

function drawClarifications(
  context: PrintContext,
  clarifications: readonly MedicalOrderPdfClarification[],
): void {
  if (clarifications.length === 0) {
    return;
  }
  drawSectionTitle(context, CLARIFICATIONS_SECTION_TITLE);
  clarifications.forEach((clarification, position) => {
    if (position > 0) {
      context.document.y += CLARIFICATION_GAP;
    }
    drawParagraph(context, clarification.heading, {
      size: PRINT_TEXT_SIZES.small,
      color: PRINT_COLORS.muted,
      font: PRINT_FONTS.semiBold,
    });
    context.document.y += CLARIFICATION_HEADING_GAP;
    drawParagraph(context, clarification.text, {
      size: PRINT_TEXT_SIZES.body,
      color: PRINT_COLORS.text,
    });
  });
}

// RF-DOC-07 y RF-DOC-03: la indicación suelta y la de la carpeta son el mismo documento.
export function drawMedicalOrder(
  context: PrintContext,
  content: MedicalOrderPdfContent,
): void {
  context.drawPageHeader = () => drawPageHeader(context.document, content);
  startNewPage(context);
  drawFields(context, content.guestFields);
  drawSectionTitle(context, TEXT_SECTION_TITLE);
  drawParagraph(context, content.text, {
    size: PRINT_TEXT_SIZES.body,
    color: PRINT_COLORS.text,
  });
  drawClarifications(context, content.clarifications);
  drawSignature(context, content.signatureLines);
  drawRecordData(context, content.recordData);
}

export async function renderMedicalOrderPdf(
  content: MedicalOrderPdfContent,
): Promise<Buffer> {
  const document = createPrintDocument({
    title: content.title,
    author: content.author,
    subject: "Documento médico-legal",
  });
  const context: PrintContext = {
    document,
    drawPageHeader: () => drawPageHeader(document, content),
  };
  const { pdf } = await renderPrintDocument(document, () => {
    drawMedicalOrder(context, content);
    drawFooters(document, content.footer);
  });
  return pdf;
}

export function buildMedicalOrderPdfFileName(
  medicalOrder: MedicalOrderDocument,
): string {
  const name = toFileNamePart(
    `${medicalOrder.guest.lastName} ${medicalOrder.guest.firstName}`,
  );
  const registeredOn = getBusinessDate(medicalOrder.registeredAt).replaceAll(
    "-",
    "",
  );
  const [, registeredTime = ""] = formatDateTime(
    medicalOrder.registeredAt,
  ).split(" ");
  return `indicaciones-${name}-${registeredOn}-${registeredTime.replace(":", "")}.pdf`;
}
