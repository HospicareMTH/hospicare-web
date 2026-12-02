import { describe, expect, it } from "vitest";

import {
  findContentTypeByFileName,
  findFileProblem,
  findSelectionProblems,
  formatFileSize,
  type SelectedFile,
} from "./schemas";

const MEGABYTE = 1024 * 1024;

function buildSelectedFile(
  overrides: Partial<SelectedFile> = {},
): SelectedFile {
  const fileName = overrides.fileName ?? "estudio.pdf";
  return {
    fileName,
    contentType: findContentTypeByFileName(fileName),
    sizeBytes: MEGABYTE,
    ...overrides,
  };
}

describe("adjuntos: reglas de archivos", () => {
  it("RF-ADJ-01: reconoce PDF, JPG, PNG, Word y Excel por su extensión, sin importar mayúsculas", () => {
    expect(findContentTypeByFileName("informe.PDF")).toBe("application/pdf");
    expect(findContentTypeByFileName("foto.jpeg")).toBe("image/jpeg");
    expect(findContentTypeByFileName("foto.png")).toBe("image/png");
    expect(findContentTypeByFileName("nota.docx")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(findContentTypeByFileName("planilla.xls")).toBe(
      "application/vnd.ms-excel",
    );
    expect(findContentTypeByFileName("programa.exe")).toBeNull();
    expect(findContentTypeByFileName("sin-extension")).toBeNull();
  });

  it("RF-ADJ-01: rechaza un tipo no permitido o que no coincide con la extensión", () => {
    const notAllowed =
      "No se puede subir este tipo de archivo. Elegí un PDF, una imagen JPG o PNG, o un archivo de Word o Excel.";

    expect(findFileProblem(buildSelectedFile())).toBeNull();
    expect(
      findFileProblem(buildSelectedFile({ fileName: "pagina.html" })),
    ).toBe(notAllowed);
    expect(
      findFileProblem(buildSelectedFile({ contentType: "image/png" })),
    ).toBe(notAllowed);
  });

  it("RF-ADJ-01: limita las imágenes a 8 MB y el resto a 16 MB, y rechaza archivos vacíos", () => {
    expect(
      findFileProblem(
        buildSelectedFile({ fileName: "foto.jpg", sizeBytes: 8 * MEGABYTE }),
      ),
    ).toBeNull();
    expect(
      findFileProblem(
        buildSelectedFile({ fileName: "foto.jpg", sizeBytes: 9 * MEGABYTE }),
      ),
    ).toBe("Pesa 9 MB y el máximo para una imagen es 8 MB.");
    expect(
      findFileProblem(buildSelectedFile({ sizeBytes: 16.5 * MEGABYTE })),
    ).toBe("Pesa 16,5 MB y el máximo para un PDF es 16 MB.");
    expect(findFileProblem(buildSelectedFile({ sizeBytes: 0 }))).toBe(
      "El archivo está vacío.",
    );
  });

  it("RF-ADJ-02: exige un nombre sin carpeta y de hasta 255 caracteres", () => {
    expect(
      findFileProblem(
        buildSelectedFile({ fileName: `${"a".repeat(252)}.pdf` }),
      ),
    ).toBe(
      "El nombre tiene más de 255 caracteres. Cambiale el nombre y volvé a elegirlo.",
    );
    expect(
      findFileProblem(buildSelectedFile({ fileName: "carpeta/estudio.pdf" })),
    ).toBe(
      "El nombre del archivo no es válido. Cambiale el nombre y volvé a elegirlo.",
    );
  });

  it("RF-ADJ-01: cuenta los límites por tipo dentro de una misma carga", () => {
    const fourOfEach = [
      ...Array.from({ length: 4 }, () => buildSelectedFile()),
      ...Array.from({ length: 4 }, () =>
        buildSelectedFile({ fileName: "foto.png" }),
      ),
      ...Array.from({ length: 2 }, () =>
        buildSelectedFile({ fileName: "nota.docx" }),
      ),
    ];

    expect(findSelectionProblems(fourOfEach)).toEqual([]);
    expect(
      findSelectionProblems([
        ...fourOfEach,
        buildSelectedFile({ fileName: "planilla.xlsx" }),
      ]),
    ).toEqual([
      "Elegiste 3 archivos de Word o Excel: se pueden subir hasta 2 por vez.",
    ]);
    expect(findSelectionProblems([])).toEqual(["Elegí al menos un archivo."]);
  });

  it("RF-ADJ-02: muestra el tamaño en KB o MB", () => {
    expect(formatFileSize(10)).toBe("1 KB");
    expect(formatFileSize(350 * 1024)).toBe("350 KB");
    expect(formatFileSize(1.25 * MEGABYTE)).toBe("1,3 MB");
  });
});
