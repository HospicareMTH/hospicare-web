import { describeRecordAuthor } from "@/components/shared/record-author";
import { formatDateTime, getBusinessDate } from "@/platform/dates";
import {
  createPrintDocument,
  describeGuestFooter,
  drawBand,
  drawCenteredText,
  drawFields,
  drawFooters,
  drawHeaderLogo,
  drawRecordData,
  drawRule,
  drawSections,
  drawSignature,
  drawWatermark,
  PRINT_COLORS,
  PRINT_FONTS,
  PRINT_TEXT_SIZES,
  type PrintContext,
  type PrintField,
  type PrintSection,
  renderPrintDocument,
  startNewPage,
  toFileNamePart,
} from "@/platform/print-document";

import {
  EPICRISIS_SECTION_IDS,
  EPICRISIS_SECTION_LABELS,
} from "../components/epicrisis-sections";
import { buildClosureItems, buildSectionItems } from "../epicrisis-items";
import { EPICRISIS_STATUS_LABELS } from "../schemas";
import type { EpicrisisView } from "../service";

const HEADER_LOGO_WIDTH = 150;
const DOCUMENT_TITLE = "EPICRISIS";
const ANNULLED_BAND_TEXT = "ANULADA";
const BLANK_LICENSE_LINE = "Matrícula: ______________________";

export type EpicrisisPdfContent = {
  title: string;
  issuedLine: string;
  isAnnulled: boolean;
  patient: PrintField[];
  sections: PrintSection[];
  signatureLines: string[];
  recordData: PrintField[];
  footer: string;
};

function guestFullName(epicrisis: EpicrisisView): string {
  return `${epicrisis.guestFirstName} ${epicrisis.guestLastName}`;
}

// RF-DOC-01: firma a mano sobre la línea, con aclaración y matrícula; sin matrícula queda en blanco.
function buildSignatureLines(epicrisis: EpicrisisView): string[] {
  return [
    epicrisis.issuerName,
    epicrisis.issuerLicenseNumber
      ? `Matrícula ${epicrisis.issuerLicenseNumber}`
      : BLANK_LICENSE_LINE,
  ];
}

function buildRecordData(epicrisis: EpicrisisView): PrintField[] {
  const fields: PrintField[] = [
    {
      label: "Emitida",
      value: `${formatDateTime(epicrisis.createdAt)} por ${epicrisis.issuerName}`,
    },
    {
      label: "Límite para modificarla o anularla",
      value: formatDateTime(epicrisis.editableUntil),
    },
  ];
  if (epicrisis.lastUpdate) {
    fields.push({
      label: "Última modificación",
      value: `${formatDateTime(epicrisis.lastUpdate.occurredAt)} por ${describeRecordAuthor(epicrisis.lastUpdate.actorName)}`,
    });
  }
  if (epicrisis.annulment) {
    fields.push({
      label: "Anulada",
      value: `${formatDateTime(epicrisis.annulment.occurredAt)} por ${describeRecordAuthor(epicrisis.annulment.actorName)}. Motivo: ${epicrisis.annulment.reason}`,
      isWide: true,
    });
  }
  return fields;
}

export function buildEpicrisisPdfContent(
  epicrisis: EpicrisisView,
): EpicrisisPdfContent {
  const fullName = guestFullName(epicrisis);
  const sectionItems = buildSectionItems(epicrisis);
  return {
    title: `Epicrisis de ${fullName}`,
    issuedLine: `Documento médico-legal · Emitida el ${formatDateTime(epicrisis.createdAt)} · ${EPICRISIS_STATUS_LABELS[epicrisis.status]}`,
    isAnnulled: epicrisis.annulment !== null,
    patient: [
      { label: "Paciente", value: fullName, isWide: true },
      ...buildClosureItems(epicrisis),
    ],
    sections: EPICRISIS_SECTION_IDS.map((sectionId) => ({
      title: EPICRISIS_SECTION_LABELS[sectionId],
      fields: sectionItems[sectionId],
    })),
    signatureLines: buildSignatureLines(epicrisis),
    recordData: buildRecordData(epicrisis),
    footer: describeGuestFooter("Epicrisis", {
      fullName,
      clinicalRecordNumber: epicrisis.guestClinicalRecordNumber,
      dni: epicrisis.guestDni,
    }),
  };
}

function drawPageHeader(
  document: PDFKit.PDFDocument,
  content: EpicrisisPdfContent,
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
  y = drawCenteredText(document, content.issuedLine, y + 6, {
    font: PRINT_FONTS.regular,
    size: PRINT_TEXT_SIZES.small,
    color: PRINT_COLORS.muted,
  });
  // RF-DOC-01: una epicrisis anulada lo muestra en cada hoja.
  if (content.isAnnulled) {
    y = drawBand(document, ANNULLED_BAND_TEXT, y + 6, {
      background: PRINT_COLORS.annulled,
      text: PRINT_COLORS.onAnnulled,
    });
  }
  document.y = y + 12;
}

// RF-DOC-01 y RF-DOC-03: la epicrisis suelta y la de la carpeta son el mismo documento.
export function drawEpicrisis(
  context: PrintContext,
  content: EpicrisisPdfContent,
): void {
  context.drawPageHeader = () => drawPageHeader(context.document, content);
  startNewPage(context);
  drawFields(context, content.patient);
  drawSections(context, content.sections);
  drawSignature(context, content.signatureLines);
  drawRecordData(context, content.recordData);
}

export async function renderEpicrisisPdf(
  epicrisis: EpicrisisView,
): Promise<Buffer> {
  const content = buildEpicrisisPdfContent(epicrisis);
  const document = createPrintDocument({
    title: content.title,
    author: epicrisis.issuerName,
    subject: "Documento médico-legal",
  });
  const context: PrintContext = {
    document,
    drawPageHeader: () => drawPageHeader(document, content),
  };
  const { pdf } = await renderPrintDocument(document, () => {
    drawEpicrisis(context, content);
    drawFooters(document, content.footer);
  });
  return pdf;
}

export function buildEpicrisisPdfFileName(epicrisis: EpicrisisView): string {
  const name = toFileNamePart(
    `${epicrisis.guestLastName} ${epicrisis.guestFirstName}`,
  );
  const issuedOn = getBusinessDate(epicrisis.createdAt).replaceAll("-", "");
  return `epicrisis-${name}-${issuedOn}.pdf`;
}
