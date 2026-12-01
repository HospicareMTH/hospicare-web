import { describe, expect, it } from "vitest";

import { formatDni, removeDniSeparators, toDniSearchTerm } from "./dni";

describe("removeDniSeparators", () => {
  it("RN-10: quita puntos, guiones y espacios", () => {
    expect(removeDniSeparators(" 12.345-678 ")).toBe("12345678");
  });
});

describe("formatDni", () => {
  it("muestra el DNI con puntos de miles", () => {
    expect(formatDni("12345678")).toBe("12.345.678");
    expect(formatDni("1234567")).toBe("1.234.567");
  });
});

describe("toDniSearchTerm", () => {
  it("RN-10: compara un DNI escrito con separadores como se guarda", () => {
    expect(toDniSearchTerm("12.345.678")).toBe("12345678");
  });

  it("deja igual una búsqueda que no es un DNI", () => {
    expect(toDniSearchTerm("Pérez 2")).toBe("Pérez 2");
  });
});
