import { PassThrough } from "node:stream";

import { stream } from "exceljs";

import { getBusinessDate, toBusinessClock } from "./dates";
import { INSTITUTION_NAME } from "./institution";

type ColumnBase = { header: string; width: number };

export type SpreadsheetColumn<Row> = ColumnBase &
  (
    | { kind: "text"; value: (row: Row) => string | null }
    | { kind: "number"; value: (row: Row) => number | null }
    | { kind: "date"; value: (row: Row) => string | null }
    | { kind: "dateTime"; value: (row: Row) => Date | null }
  );

type CellValue = string | number | Date | null;

const DATE_FORMAT = "dd/mm/yyyy";
const DATE_TIME_FORMAT = "dd/mm/yyyy hh:mm";
const TEXT_FORMAT = "@";

const NUMBER_FORMATS: Record<SpreadsheetColumn<never>["kind"], string | null> =
  {
    text: TEXT_FORMAT,
    number: null,
    date: DATE_FORMAT,
    dateTime: DATE_TIME_FORMAT,
  };

function toCellValue<Row>(column: SpreadsheetColumn<Row>, row: Row): CellValue {
  switch (column.kind) {
    case "text":
    case "number":
      return column.value(row);
    case "date": {
      const isoDate = column.value(row);
      return isoDate ? new Date(`${isoDate}T00:00:00Z`) : null;
    }
    case "dateTime": {
      const instant = column.value(row);
      return instant ? toBusinessClock(instant) : null;
    }
  }
}

export type RenderedSpreadsheet = { file: Buffer; rowCount: number };

// RF-TAB-02: escribe la planilla por tandas, sin guardar todas las filas en memoria.
export async function renderSpreadsheet<Row>({
  sheetName,
  columns,
  batches,
}: {
  sheetName: string;
  columns: readonly SpreadsheetColumn<Row>[];
  batches: AsyncIterable<readonly Row[]>;
}): Promise<RenderedSpreadsheet> {
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve, reject) => {
    output.on("end", resolve);
    output.on("error", reject);
  });

  const workbook = new stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: false,
  });
  workbook.creator = INSTITUTION_NAME;
  workbook.lastModifiedBy = INSTITUTION_NAME;
  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  worksheet.columns = columns.map((column) => {
    const numberFormat = NUMBER_FORMATS[column.kind];
    return {
      header: column.header,
      width: column.width,
      style: numberFormat ? { numFmt: numberFormat } : {},
    };
  });
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.commit();

  let rowCount = 0;
  for await (const batch of batches) {
    for (const row of batch) {
      worksheet
        .addRow(columns.map((column) => toCellValue(column, row)))
        .commit();
      rowCount += 1;
    }
  }
  worksheet.commit();
  await workbook.commit();
  await finished;
  return { file: Buffer.concat(chunks), rowCount };
}

const SPREADSHEET_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// RNF-06 y SC-08: un listado clínico no se guarda en ninguna caché. RNF-20: tampoco se indexa.
const PRIVATE_FILE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const EXPORT_FAILED_MESSAGE =
  "No pudimos preparar el archivo de Excel. Volvé a intentarlo.";

// RF-TAB-02: entrega la planilla ya generada y registrada, o un aviso si algo falló.
export async function respondWithSpreadsheet(
  listName: string,
  exportList: () => Promise<RenderedSpreadsheet>,
): Promise<Response> {
  try {
    const { file } = await exportList();
    return new Response(new Uint8Array(file), {
      headers: {
        ...PRIVATE_FILE_HEADERS,
        "Content-Type": SPREADSHEET_CONTENT_TYPE,
        "Content-Length": String(file.byteLength),
        "Content-Disposition": `attachment; filename="${buildSpreadsheetFileName(listName)}"`,
      },
    });
  } catch (error) {
    console.error(`No se pudo exportar el listado ${listName}.`, error);
    return new Response(EXPORT_FAILED_MESSAGE, {
      status: 500,
      headers: {
        ...PRIVATE_FILE_HEADERS,
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }
}

// RF-TAB-02: el nombre lleva el listado y el día de Buenos Aires, nunca datos personales.
export function buildSpreadsheetFileName(
  listName: string,
  now: Date = new Date(),
): string {
  return `${listName}-${getBusinessDate(now)}.xlsx`;
}
