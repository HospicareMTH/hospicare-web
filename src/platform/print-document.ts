import { readFileSync } from "node:fs";
import { join } from "node:path";

import PDFDocument from "pdfkit";

import { EMPTY_VALUE_LABEL } from "@/components/shared/detail-list";

import { formatDni } from "./dni";
import { INSTITUTION_NAME } from "./institution";

export type PrintField = { label: string; value: string; isWide?: boolean };

// Una sección sin datos puede explicar por qué, en lugar de mostrar campos vacíos.
export type PrintSection = {
  title: string;
  fields: PrintField[];
  notice?: string | null;
  subsections?: PrintSection[];
};

export type PrintContext = {
  document: PDFKit.PDFDocument;
  // Cada hoja nueva repite la marca de agua y el encabezado.
  drawPageHeader: () => void;
};

const PAGE = {
  width: 595.28,
  height: 841.89,
  marginX: 42,
  marginTop: 34,
  marginBottom: 30,
};

const FOOTER_RESERVE = 22;
const CONTENT_WIDTH = PAGE.width - PAGE.marginX * 2;
const CONTENT_BOTTOM = PAGE.height - PAGE.marginBottom - FOOTER_RESERVE;
const COLUMN_GAP = 22;
const COLUMN_WIDTH = (CONTENT_WIDTH - COLUMN_GAP) / 2;
const PAGE_CONTENT_HEIGHT = CONTENT_BOTTOM - PAGE.marginTop;

export const PRINT_TEXT_SIZES = {
  body: 10.5,
  small: 8.5,
  footer: 7.5,
  sectionTitle: 10.5,
  documentTitle: 16,
};

const ROW_GAP = 2.6;
const SECTION_GAP_BEFORE = 11;
const SECTION_GAP_AFTER = 5;
const SUBSECTION_GAP_BEFORE = 8;
// Un título de sección no queda solo al pie: se reserva lugar para dos renglones.
const SECTION_TITLE_RESERVE = 52;

export const PRINT_COLORS = {
  text: "#172033",
  muted: "#64748b",
  border: "#cbd5e1",
  brand: "#005591",
  annulled: "#b42318",
  onAnnulled: "#ffffff",
};

export const PRINT_FONTS = {
  regular: "IBMPlexSans",
  semiBold: "IBMPlexSans-SemiBold",
};

const FONT_FILES = {
  [PRINT_FONTS.regular]: "ibm-plex-sans-latin-400-normal.woff",
  [PRINT_FONTS.semiBold]: "ibm-plex-sans-latin-600-normal.woff",
};

type Logo = { viewBoxWidth: number; viewBoxHeight: number; paths: string[] };

const LOGO_FILES = {
  horizontal: "HMT-Logo-horizontal-azul.svg",
  vertical: "HMT-Logo-vertical-azul.svg",
} as const;

const WATERMARK_WIDTH = 380;
const WATERMARK_OPACITY = 0.06;

function readFontFile(fileName: string): Buffer {
  return readFileSync(
    join(
      process.cwd(),
      "node_modules",
      "@fontsource",
      "ibm-plex-sans",
      "files",
      fileName,
    ),
  );
}

// Los logos son solo trazos de un color: se dibujan con PDFKit sin interpretar el SVG completo.
function readLogo(fileName: string): Logo {
  const svg = readFileSync(
    join(process.cwd(), "public", "hmt-logos", fileName),
    "utf8",
  );
  const viewBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!viewBox?.[1] || !viewBox[2]) {
    throw new Error(`El logo ${fileName} no tiene viewBox.`);
  }
  const paths = [...svg.matchAll(/\sd="([^"]+)"/g)].flatMap(([, path]) =>
    path ? [path] : [],
  );
  return {
    viewBoxWidth: Number(viewBox[1]),
    viewBoxHeight: Number(viewBox[2]),
    paths,
  };
}

function drawLogo(
  document: PDFKit.PDFDocument,
  logo: Logo,
  {
    x,
    y,
    width,
    opacity,
  }: { x: number; y: number; width: number; opacity: number },
): number {
  const scale = width / logo.viewBoxWidth;
  document.save().translate(x, y).scale(scale).fillOpacity(opacity);
  for (const path of logo.paths) {
    document.path(path).fill(PRINT_COLORS.brand);
  }
  document.restore();
  return logo.viewBoxHeight * scale;
}

export function createPrintDocument(info: {
  title: string;
  author: string;
  subject: string;
}): PDFKit.PDFDocument {
  const document = new PDFDocument({
    size: "A4",
    margins: {
      top: PAGE.marginTop,
      bottom: PAGE.marginBottom + FOOTER_RESERVE,
      left: PAGE.marginX,
      right: PAGE.marginX,
    },
    autoFirstPage: false,
    bufferPages: true,
    info: {
      Title: info.title,
      Author: info.author,
      Subject: info.subject,
      Creator: INSTITUTION_NAME,
      Producer: INSTITUTION_NAME,
    },
  });
  for (const [name, fileName] of Object.entries(FONT_FILES)) {
    document.registerFont(name, readFontFile(fileName));
  }
  return document;
}

export function drawWatermark(document: PDFKit.PDFDocument): void {
  const logo = readLogo(LOGO_FILES.vertical);
  const height = (logo.viewBoxHeight * WATERMARK_WIDTH) / logo.viewBoxWidth;
  drawLogo(document, logo, {
    x: (PAGE.width - WATERMARK_WIDTH) / 2,
    y: (PAGE.height - height) / 2,
    width: WATERMARK_WIDTH,
    opacity: WATERMARK_OPACITY,
  });
}

// Dibuja el logo horizontal centrado arriba y devuelve dónde sigue el contenido.
export function drawHeaderLogo(
  document: PDFKit.PDFDocument,
  width: number,
): number {
  const height = drawLogo(document, readLogo(LOGO_FILES.horizontal), {
    x: (PAGE.width - width) / 2,
    y: PAGE.marginTop,
    width,
    opacity: 1,
  });
  return PAGE.marginTop + height;
}

export function drawRule(
  document: PDFKit.PDFDocument,
  y: number,
  options: { color?: string; width?: number } = {},
): void {
  document
    .strokeColor(options.color ?? PRINT_COLORS.border)
    .lineWidth(options.width ?? 0.5)
    .moveTo(PAGE.marginX, y)
    .lineTo(PAGE.width - PAGE.marginX, y)
    .stroke();
}

export function drawCenteredText(
  document: PDFKit.PDFDocument,
  text: string,
  y: number,
  style: {
    font: string;
    size: number;
    color: string;
    characterSpacing?: number;
  },
): number {
  document
    .font(style.font)
    .fontSize(style.size)
    .fillColor(style.color)
    .text(text, PAGE.marginX, y, {
      align: "center",
      width: CONTENT_WIDTH,
      characterSpacing: style.characterSpacing ?? 0,
    });
  return document.y;
}

export function drawBand(
  document: PDFKit.PDFDocument,
  text: string,
  y: number,
  colors: { background: string; text: string },
): number {
  const padding = 5;
  document.font(PRINT_FONTS.semiBold).fontSize(PRINT_TEXT_SIZES.body);
  const textHeight = document.heightOfString(text, {
    width: CONTENT_WIDTH - padding * 2,
  });
  const height = textHeight + padding * 2;
  document.rect(PAGE.marginX, y, CONTENT_WIDTH, height).fill(colors.background);
  document
    .fillColor(colors.text)
    .text(text, PAGE.marginX + padding, y + padding, {
      align: "center",
      width: CONTENT_WIDTH - padding * 2,
    });
  return y + height;
}

export function startNewPage(context: PrintContext): void {
  context.document.addPage();
  context.drawPageHeader();
}

function availableHeight(context: PrintContext): number {
  return CONTENT_BOTTOM - context.document.y;
}

export function ensureSpace(context: PrintContext, neededHeight: number): void {
  if (neededHeight > availableHeight(context)) {
    startNewPage(context);
  }
}

function displayValue(value: string): string {
  return value === "" ? EMPTY_VALUE_LABEL : value;
}

function fieldText(field: PrintField): string {
  return `${field.label}: ${displayValue(field.value)}`;
}

// Se mide todo en semibold: es el caso más ancho y evita superposiciones.
function measureField(
  document: PDFKit.PDFDocument,
  field: PrintField,
  width: number,
  size: number,
): number {
  return document
    .font(PRINT_FONTS.semiBold)
    .fontSize(size)
    .heightOfString(fieldText(field), { width });
}

function drawField(
  document: PDFKit.PDFDocument,
  field: PrintField,
  position: { x: number; y: number; width: number },
  style: { size: number; color: string },
): void {
  document
    .font(PRINT_FONTS.semiBold)
    .fontSize(style.size)
    .fillColor(style.color)
    .text(`${field.label}: `, position.x, position.y, {
      width: position.width,
      continued: true,
    })
    .font(PRINT_FONTS.regular)
    .text(displayValue(field.value));
}

// Texto libre que puede pasar de hoja: el salto propio conserva encabezado y marca de agua.
export function drawParagraph(
  context: PrintContext,
  text: string,
  style: { size: number; color: string; font?: string },
): void {
  const { document } = context;
  const applyStyle = () =>
    document
      .font(style.font ?? PRINT_FONTS.regular)
      .fontSize(style.size)
      .fillColor(style.color);
  ensureSpace(context, applyStyle().currentLineHeight(true) * 2);
  applyStyle();
  const onPageAdded = () => {
    document.off("pageAdded", onPageAdded);
    context.drawPageHeader();
    applyStyle();
    document.x = PAGE.marginX;
    document.on("pageAdded", onPageAdded);
  };
  document.on("pageAdded", onPageAdded);
  document.text(text, PAGE.marginX, document.y, {
    width: CONTENT_WIDTH,
    lineGap: 1,
  });
  document.off("pageAdded", onPageAdded);
}

function drawLongField(
  context: PrintContext,
  field: PrintField,
  style: { size: number; color: string },
): void {
  ensureSpace(context, style.size * 4);
  context.document
    .font(PRINT_FONTS.semiBold)
    .fontSize(style.size)
    .fillColor(style.color)
    .text(`${field.label}:`, PAGE.marginX, context.document.y, {
      width: CONTENT_WIDTH,
    });
  drawParagraph(context, field.value, style);
  context.document.y += ROW_GAP;
}

function groupIntoRows(fields: readonly PrintField[]): PrintField[][] {
  const rows: PrintField[][] = [];
  let pending: PrintField[] = [];
  for (const field of fields) {
    if (field.isWide) {
      if (pending.length > 0) {
        rows.push(pending);
        pending = [];
      }
      rows.push([field]);
      continue;
    }
    pending.push(field);
    if (pending.length === 2) {
      rows.push(pending);
      pending = [];
    }
  }
  if (pending.length > 0) {
    rows.push(pending);
  }
  return rows;
}

// RF-DOC-01: los datos van en dos columnas; los textos largos, a todo el ancho.
export function drawFields(
  context: PrintContext,
  fields: readonly PrintField[],
  options: { size?: number; color?: string } = {},
): void {
  const style = {
    size: options.size ?? PRINT_TEXT_SIZES.body,
    color: options.color ?? PRINT_COLORS.text,
  };
  for (const row of groupIntoRows(fields)) {
    const widths = row.map((field) =>
      field.isWide ? CONTENT_WIDTH : COLUMN_WIDTH,
    );
    const rowHeight = Math.max(
      ...row.map((field, index) =>
        measureField(
          context.document,
          field,
          widths[index] ?? COLUMN_WIDTH,
          style.size,
        ),
      ),
    );
    const [onlyField] = row;
    if (row.length === 1 && onlyField && rowHeight > PAGE_CONTENT_HEIGHT / 2) {
      drawLongField(context, onlyField, style);
      continue;
    }
    ensureSpace(context, rowHeight + ROW_GAP);
    const y = context.document.y;
    row.forEach((field, index) => {
      drawField(
        context.document,
        field,
        {
          x: PAGE.marginX + index * (COLUMN_WIDTH + COLUMN_GAP),
          y,
          width: widths[index] ?? COLUMN_WIDTH,
        },
        style,
      );
    });
    context.document.y = y + rowHeight + ROW_GAP;
  }
}

export function drawSectionTitle(context: PrintContext, title: string): void {
  ensureSpace(context, SECTION_GAP_BEFORE + SECTION_TITLE_RESERVE);
  context.document.y += SECTION_GAP_BEFORE;
  const y = context.document.y;
  context.document
    .font(PRINT_FONTS.semiBold)
    .fontSize(PRINT_TEXT_SIZES.sectionTitle)
    .fillColor(PRINT_COLORS.brand)
    .text(title.toLocaleUpperCase("es-AR"), PAGE.marginX, y, {
      width: CONTENT_WIDTH,
      characterSpacing: 0.8,
    });
  const lineY = y + PRINT_TEXT_SIZES.sectionTitle + 3;
  drawRule(context.document, lineY, { color: PRINT_COLORS.brand });
  context.document.y = lineY + SECTION_GAP_AFTER;
}

function drawSubsectionTitle(context: PrintContext, title: string): void {
  ensureSpace(context, SUBSECTION_GAP_BEFORE + SECTION_TITLE_RESERVE);
  context.document.y += SUBSECTION_GAP_BEFORE;
  context.document
    .font(PRINT_FONTS.semiBold)
    .fontSize(PRINT_TEXT_SIZES.body)
    .fillColor(PRINT_COLORS.brand)
    .text(title, PAGE.marginX, context.document.y, { width: CONTENT_WIDTH });
  context.document.y += SECTION_GAP_AFTER;
}

function drawSectionBody(context: PrintContext, section: PrintSection): void {
  if (section.notice) {
    drawParagraph(context, section.notice, {
      size: PRINT_TEXT_SIZES.body,
      color: PRINT_COLORS.muted,
    });
  }
  drawFields(context, section.fields);
}

export function drawSections(
  context: PrintContext,
  sections: readonly PrintSection[],
): void {
  for (const section of sections) {
    drawSectionTitle(context, section.title);
    drawSectionBody(context, section);
    for (const subsection of section.subsections ?? []) {
      drawSubsectionTitle(context, subsection.title);
      drawSectionBody(context, subsection);
    }
  }
}

// RF-DOC-01: una línea para firmar a mano, con la aclaración y la matrícula debajo.
export function drawSignature(
  context: PrintContext,
  lines: readonly string[],
): void {
  const width = 220;
  const lineHeight = PRINT_TEXT_SIZES.small + 4;
  const signatureSpace = 28;
  ensureSpace(context, signatureSpace + lineHeight * lines.length + 10);
  const x = PAGE.width - PAGE.marginX - width;
  const lineY = context.document.y + signatureSpace;
  context.document
    .strokeColor(PRINT_COLORS.text)
    .lineWidth(0.6)
    .moveTo(x, lineY)
    .lineTo(x + width, lineY)
    .stroke();
  let y = lineY + 4;
  for (const line of lines) {
    context.document
      .font(PRINT_FONTS.regular)
      .fontSize(PRINT_TEXT_SIZES.small)
      .fillColor(PRINT_COLORS.text)
      .text(line, x, y, { align: "center", width });
    y = context.document.y;
  }
  context.document.y = y + 6;
}

export function drawRecordData(
  context: PrintContext,
  fields: readonly PrintField[],
): void {
  ensureSpace(context, 40);
  const y = context.document.y + 4;
  drawRule(context.document, y);
  context.document.y = y + 4;
  drawFields(context, fields, {
    size: PRINT_TEXT_SIZES.small,
    color: PRINT_COLORS.muted,
  });
}

const PAGE_NUMBER_WIDTH = 80;

// RF-DOC-04: el pie identifica al huésped por su nombre, su número de historia clínica y su DNI.
export function describeGuestFooter(
  documentName: string,
  guest: { fullName: string; clinicalRecordNumber: number; dni: string },
): string {
  return `${documentName} de ${guest.fullName} · Historia clínica N.° ${guest.clinicalRecordNumber} · DNI ${formatDni(guest.dni)}`;
}

// RF-DOC-04: cada hoja identifica el documento y su número de página.
export function drawFooters(
  document: PDFKit.PDFDocument,
  identification: string,
): void {
  const range = document.bufferedPageRange();
  const lineY = PAGE.height - PAGE.marginBottom + 4;
  const textY = lineY + 5;
  const textOptions = { height: 10, lineBreak: false };
  for (let index = range.start; index < range.start + range.count; index += 1) {
    document.switchToPage(index);
    // El pie está debajo del margen: sin esto PDFKit agregaría una hoja.
    const bottomMargin = document.page.margins.bottom;
    document.page.margins.bottom = 0;
    drawRule(document, lineY);
    document
      .font(PRINT_FONTS.regular)
      .fontSize(PRINT_TEXT_SIZES.footer)
      .fillColor(PRINT_COLORS.muted)
      .text(identification, PAGE.marginX, textY, {
        width: CONTENT_WIDTH - PAGE_NUMBER_WIDTH,
        ...textOptions,
      })
      .text(`Página ${index + 1} de ${range.count}`, PAGE.marginX, textY, {
        align: "right",
        width: CONTENT_WIDTH,
        ...textOptions,
      });
    document.page.margins.bottom = bottomMargin;
  }
}

const INDEX_LINE_HEIGHT = 20;
const INDEX_TEXT_OFFSET = 5;
const INDEX_NESTED_INDENT = 14;
const INDEX_PAGE_COLUMN_WIDTH = 60;

// Sin número de página, la entrada no tiene hojas propias y su título explica por qué.
export type PrintIndexEntry = {
  title: string;
  pageNumber: number | null;
  isNested?: boolean;
};

export function countIndexLinesThatFit(startY: number): number {
  return Math.floor((CONTENT_BOTTOM - startY) / INDEX_LINE_HEIGHT);
}

// Una entrada del índice: el título a la izquierda y su página a la derecha.
export function drawIndexLine(
  document: PDFKit.PDFDocument,
  entry: PrintIndexEntry,
  y: number,
): number {
  const textY = y + INDEX_TEXT_OFFSET;
  const textOptions = { height: INDEX_LINE_HEIGHT, lineBreak: false };
  const indent = entry.isNested ? INDEX_NESTED_INDENT : 0;
  document
    .font(PRINT_FONTS.regular)
    .fontSize(PRINT_TEXT_SIZES.body)
    .fillColor(PRINT_COLORS.text)
    .text(entry.title, PAGE.marginX + indent, textY, {
      width: CONTENT_WIDTH - INDEX_PAGE_COLUMN_WIDTH - indent,
      ellipsis: true,
      ...textOptions,
    });
  if (entry.pageNumber !== null) {
    document.text(String(entry.pageNumber), PAGE.marginX, textY, {
      align: "right",
      width: CONTENT_WIDTH,
      ...textOptions,
    });
  }
  const nextY = y + INDEX_LINE_HEIGHT;
  drawRule(document, nextY);
  return nextY;
}

export function toFileNamePart(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

export type PrintBox = { x: number; y: number; width: number; height: number };

export const PRINT_PAGE_HEIGHT = PAGE.height;

// El lugar que queda para el contenido desde una altura hasta el pie.
export function findContentBoxBelow(top: number): PrintBox {
  return {
    x: PAGE.marginX,
    y: top,
    width: CONTENT_WIDTH,
    height: CONTENT_BOTTOM - top,
  };
}

// Devuelve el PDF y lo que el dibujo informó, como la cantidad de páginas.
export async function renderPrintDocument<Drawn>(
  document: PDFKit.PDFDocument,
  draw: () => Drawn | Promise<Drawn>,
): Promise<{ pdf: Buffer; drawn: Drawn }> {
  const chunks: Buffer[] = [];
  const output = new Promise<Buffer>((resolve, reject) => {
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });
  const drawn = await draw();
  document.end();
  return { pdf: await output, drawn };
}
