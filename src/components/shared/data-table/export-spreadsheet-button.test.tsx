import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  EXPORT_FAILED_MESSAGE,
  EXPORT_FORBIDDEN_MESSAGE,
  ExportSpreadsheetButton,
} from "./export-spreadsheet-button";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("next/navigation", () => ({
  useSearchParams: () =>
    new URLSearchParams("buscar=ana&origen=admision&pagina=3&filas=100"),
}));
vi.mock("sonner", () => ({ toast: { error: toastError } }));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  URL.createObjectURL = vi.fn(() => "blob:exportacion");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  toastError.mockReset();
});

function clickExport() {
  render(<ExportSpreadsheetButton exportPath="/huespedes/exportar" />);
  fireEvent.click(screen.getByRole("button", { name: "Exportar a Excel" }));
}

describe("RF-TAB-02: botón Exportar a Excel", () => {
  it("pide la búsqueda y los filtros actuales, sin la página ni las filas por página", async () => {
    fetchMock.mockResolvedValue(
      new Response("planilla", {
        headers: {
          "Content-Disposition":
            'attachment; filename="huespedes-2026-12-02.xlsx"',
        },
      }),
    );
    const clickLink = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    clickExport();

    await waitFor(() => expect(clickLink).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      "/huespedes/exportar?buscar=ana&origen=admision",
    );
    expect(clickLink.mock.contexts[0]).toHaveProperty(
      "download",
      "huespedes-2026-12-02.xlsx",
    );
    expect(toastError).not.toHaveBeenCalled();
    clickLink.mockRestore();
  });

  it("avisa que falta permiso cuando el servidor lo rechaza", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 403 }));

    clickExport();

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(EXPORT_FORBIDDEN_MESSAGE),
    );
  });

  it("avisa que no se pudo preparar el archivo cuando falla", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 500 }));

    clickExport();

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(EXPORT_FAILED_MESSAGE),
    );
    expect(
      screen.getByRole("button", { name: "Exportar a Excel" }),
    ).toBeEnabled();
  });

  it("muestra que está preparando el archivo mientras espera", async () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));

    clickExport();

    expect(
      await screen.findByRole("button", { name: "Preparando el archivo…" }),
    ).toBeDisabled();
  });
});
