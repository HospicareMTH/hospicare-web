import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, type MockInstance, vi } from "vitest";

import type { FolderPrintOptions } from "../schemas";
import { PrintFolderDialog } from "./print-folder-dialog";

const GUEST_ID = "00000000-0000-4000-8000-000000000001";
const FIRST_EPICRISIS_ID = "00000000-0000-4000-8000-000000000021";
const SECOND_EPICRISIS_ID = "00000000-0000-4000-8000-000000000022";
const REPORT_ID = "00000000-0000-4000-8000-000000000031";
const SPREADSHEET_ID = "00000000-0000-4000-8000-000000000032";

const OPTIONS: FolderPrintOptions = {
  annulledEpicrises: [
    {
      id: FIRST_EPICRISIS_ID,
      label: "Emitida el 03/11/2026 · Anulada el 05/11/2026",
      unprintableReason: null,
    },
    {
      id: SECOND_EPICRISIS_ID,
      label: "Emitida el 10/11/2026 · Anulada el 11/11/2026",
      unprintableReason: null,
    },
  ],
  attachments: [
    {
      id: REPORT_ID,
      label: "informe.pdf · Entrevista de admisión · Subido el 02/11/2026",
      unprintableReason: null,
    },
    {
      id: SPREADSHEET_ID,
      label: "planilla.xlsx · Entrevista de admisión · Subido el 02/11/2026",
      unprintableReason: "No se imprime: es un archivo de Excel",
    },
  ],
};

function renderDialog(options: FolderPrintOptions = OPTIONS) {
  const onClose = vi.fn();
  const openWindow = vi.spyOn(window, "open").mockReturnValue(null);
  render(
    <PrintFolderDialog
      guestId={GUEST_ID}
      options={options}
      onClose={onClose}
    />,
  );
  return { onClose, openWindow };
}

function printFolder() {
  const dialog = screen.getByRole("dialog", { name: "Imprimir carpeta" });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Imprimir carpeta" }),
  );
}

function openedPath(openWindow: MockInstance<typeof window.open>): URL {
  const [path] = openWindow.mock.calls[0] ?? [];
  return new URL(String(path), "http://localhost");
}

describe("carpeta del huésped: elegir qué incluir", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("RF-DOC-02: empieza en «Sí» con todo marcado y muestra por qué un adjunto no se imprime", () => {
    renderDialog();

    for (const option of [
      ...OPTIONS.annulledEpicrises,
      ...OPTIONS.attachments,
    ]) {
      expect(
        screen.getByRole("checkbox", { name: option.label }),
      ).toBeChecked();
    }
    expect(
      screen.getByText("No se imprime: es un archivo de Excel"),
    ).toBeVisible();
    expect(
      screen.getAllByRole("radio", { name: "Sí", checked: true }),
    ).toHaveLength(2);
  });

  it("RF-DOC-02: con todo marcado, la carpeta lleva todas las epicrisis anuladas y todos los adjuntos", () => {
    const { onClose, openWindow } = renderDialog();

    printFolder();

    const url = openedPath(openWindow);
    expect(url.pathname).toBe(`/huespedes/${GUEST_ID}/carpeta`);
    expect(url.searchParams.get("epicrisis-anuladas")).toBe(
      `${FIRST_EPICRISIS_ID},${SECOND_EPICRISIS_ID}`,
    );
    expect(url.searchParams.get("adjuntos")).toBe(
      `${REPORT_ID},${SPREADSHEET_ID}`,
    );
    expect(openWindow).toHaveBeenCalledWith(
      expect.any(String),
      "_blank",
      "noopener",
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("RF-DOC-02: se puede marcar de a uno y usar «Ninguna» y «Todos»", () => {
    const { openWindow } = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Ninguna" }));
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: OPTIONS.annulledEpicrises[1]?.label,
      }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: OPTIONS.attachments[0]?.label }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    printFolder();

    const url = openedPath(openWindow);
    expect(url.searchParams.get("epicrisis-anuladas")).toBe(
      SECOND_EPICRISIS_ID,
    );
    expect(url.searchParams.get("adjuntos")).toBe(
      `${REPORT_ID},${SPREADSHEET_ID}`,
    );
  });

  it("RF-DOC-02: «No» deja el grupo afuera y un «Sí» sin nada marcado cuenta como «No»", () => {
    const { openWindow } = renderDialog();

    const [epicrisesNo] = screen.getAllByRole("radio", { name: "No" });
    if (!epicrisesNo) {
      throw new Error("No se encontró la opción «No».");
    }
    fireEvent.click(epicrisesNo);
    fireEvent.click(screen.getByRole("button", { name: "Ninguno" }));
    printFolder();

    expect(
      screen.queryByRole("checkbox", {
        name: OPTIONS.annulledEpicrises[0]?.label,
      }),
    ).not.toBeInTheDocument();
    const url = openedPath(openWindow);
    expect(url.searchParams.get("epicrisis-anuladas")).toBe("");
    expect(url.searchParams.get("adjuntos")).toBe("");
  });

  it("RF-DOC-02: pregunta solo por lo que el huésped tiene", () => {
    const { openWindow } = renderDialog({
      annulledEpicrises: [],
      attachments: OPTIONS.attachments,
    });

    expect(
      screen.queryByText("¿Incluir las epicrisis anuladas?"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("radiogroup", { name: "¿Incluir los adjuntos?" }),
    ).toBeVisible();
    printFolder();

    const url = openedPath(openWindow);
    expect(url.searchParams.has("epicrisis-anuladas")).toBe(false);
  });
});
