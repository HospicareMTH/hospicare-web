import { Workbook } from "exceljs";
import { describe, expect, it } from "vitest";

import { readInBatches } from "./list-query";
import {
  buildSpreadsheetFileName,
  renderSpreadsheet,
  type SpreadsheetColumn,
} from "./spreadsheet";

type FictitiousRow = {
  name: string;
  recordNumber: number | null;
  admissionDate: string | null;
  createdAt: Date | null;
};

const COLUMNS: SpreadsheetColumn<FictitiousRow>[] = [
  { kind: "text", header: "Huésped", width: 30, value: (row) => row.name },
  {
    kind: "number",
    header: "N.° de historia clínica",
    width: 12,
    value: (row) => row.recordNumber,
  },
  {
    kind: "date",
    header: "Fecha de internación",
    width: 14,
    value: (row) => row.admissionDate,
  },
  {
    kind: "dateTime",
    header: "Fecha de carga",
    width: 18,
    value: (row) => row.createdAt,
  },
];

async function* inBatches(
  ...batches: FictitiousRow[][]
): AsyncGenerator<readonly FictitiousRow[]> {
  for (const batch of batches) {
    yield batch;
  }
}

async function readWorkbook(file: Buffer): Promise<Workbook> {
  const workbook = new Workbook();
  await workbook.xlsx.load(new Uint8Array(file).buffer);
  return workbook;
}

describe("RF-TAB-02: planilla de Excel", () => {
  it("escribe el encabezado y todas las filas de todas las tandas", async () => {
    const { file, rowCount } = await renderSpreadsheet({
      sheetName: "Huéspedes",
      columns: COLUMNS,
      batches: inBatches(
        [
          {
            name: "Ana Ficticia",
            recordNumber: 7,
            admissionDate: "2026-11-30",
            createdAt: new Date("2026-11-30T13:05:00Z"),
          },
        ],
        [
          {
            name: "Beto Ficticio",
            recordNumber: null,
            admissionDate: null,
            createdAt: null,
          },
        ],
      ),
    });

    expect(rowCount).toBe(2);
    const worksheet = (await readWorkbook(file)).getWorksheet("Huéspedes");
    expect(worksheet?.getRow(1).values).toEqual([
      undefined,
      "Huésped",
      "N.° de historia clínica",
      "Fecha de internación",
      "Fecha de carga",
    ]);
    expect(worksheet?.getRow(2).getCell(1).value).toBe("Ana Ficticia");
    expect(worksheet?.getRow(2).getCell(2).value).toBe(7);
    expect(worksheet?.getRow(3).getCell(2).value).toBeNull();
    expect(worksheet?.getRow(3).getCell(4).value).toBeNull();
    expect(worksheet?.rowCount).toBe(3);
  });

  it("RN-01: escribe las fechas como fecha de Excel en hora de Buenos Aires", async () => {
    const { file } = await renderSpreadsheet({
      sheetName: "Huéspedes",
      columns: COLUMNS,
      batches: inBatches([
        {
          name: "Ana Ficticia",
          recordNumber: 7,
          admissionDate: "2026-11-30",
          createdAt: new Date("2026-12-01T02:30:00Z"),
        },
      ]),
    });

    const row = (await readWorkbook(file)).getWorksheet("Huéspedes")?.getRow(2);
    expect(row?.getCell(3).value).toEqual(new Date("2026-11-30T00:00:00Z"));
    expect(row?.getCell(3).numFmt).toBe("dd/mm/yyyy");
    expect(row?.getCell(4).value).toEqual(new Date("2026-11-30T23:30:00Z"));
    expect(row?.getCell(4).numFmt).toBe("dd/mm/yyyy hh:mm");
  });

  it("RNF-07: los metadatos nombran a la institución", async () => {
    const { file } = await renderSpreadsheet({
      sheetName: "Huéspedes",
      columns: COLUMNS,
      batches: inBatches([]),
    });

    const workbook = await readWorkbook(file);
    expect(workbook.creator).toBe("Hospice Madre Teresa");
    expect(workbook.lastModifiedBy).toBe("Hospice Madre Teresa");
  });

  it("nombra el archivo con el listado y el día de Buenos Aires", () => {
    expect(
      buildSpreadsheetFileName("huespedes", new Date("2026-12-03T01:00:00Z")),
    ).toBe("huespedes-2026-12-02.xlsx");
  });
});

describe("RF-TAB-02: lectura por tandas", () => {
  it("pide tandas hasta que una viene incompleta", async () => {
    const rows = Array.from({ length: 5 }, (_, index) => index);
    const windows: { offset: number; limit: number }[] = [];

    const batches: (readonly number[])[] = [];
    for await (const batch of readInBatches(async (window) => {
      windows.push(window);
      return rows.slice(window.offset, window.offset + window.limit);
    }, 2)) {
      batches.push(batch);
    }

    expect(batches).toEqual([[0, 1], [2, 3], [4]]);
    expect(windows).toHaveLength(3);
  });

  it("no devuelve tandas vacías cuando el total es múltiplo del tamaño", async () => {
    const batches: (readonly number[])[] = [];
    for await (const batch of readInBatches(
      async ({ offset, limit }) => [0, 1, 2, 3].slice(offset, offset + limit),
      2,
    )) {
      batches.push(batch);
    }

    expect(batches).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
});
