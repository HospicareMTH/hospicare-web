import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_GUEST_SORT,
  type FolderPrintOptions,
  type LoadFolderPrintOptions,
} from "../schemas";
import type { GuestListItem } from "../service";
import { GuestsTable } from "./guests-table";

vi.mock("next/navigation", () => ({
  usePathname: () => "/huespedes",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("next/form", () => ({
  default: (props: ComponentProps<"form">) => <form {...props} />,
}));

const GUEST: GuestListItem = {
  id: "00000000-0000-4000-8000-000000000001",
  clinicalRecordNumber: 42,
  fullName: "José María Núñez",
  dni: "11222333",
  hospitalizationDate: "2026-11-12",
  healthInsuranceLabel: null,
  healthInsuranceMemberNumber: null,
  origin: "manual",
  createdAt: new Date("2026-11-12T13:00:00Z"),
  isClosed: false,
};

const WITHOUT_OPTIONS: FolderPrintOptions = {
  annulledEpicrises: [],
  attachments: [],
};

function loadOptionsWith(options: FolderPrintOptions): LoadFolderPrintOptions {
  return vi.fn(async () => ({ status: "success" as const, options }));
}

function renderTable({
  guest = GUEST,
  canPrintFolder = true,
  loadFolderPrintOptions = loadOptionsWith(WITHOUT_OPTIONS),
}: {
  guest?: GuestListItem;
  canPrintFolder?: boolean;
  loadFolderPrintOptions?: LoadFolderPrintOptions;
} = {}) {
  render(
    <GuestsTable
      page={{
        items: [guest],
        totalCount: 1,
        page: 1,
        pageCount: 1,
        pageSize: 50,
      }}
      query={{
        search: "",
        sort: DEFAULT_GUEST_SORT,
        page: 1,
        pageSize: 50,
        origin: null,
      }}
      hiddenColumns={[]}
      saveHiddenColumnsAction={vi.fn()}
      canCreateManually={false}
      canUpdate
      canAnnul
      canPrintFolder={canPrintFolder}
      loadFolderPrintOptions={loadFolderPrintOptions}
      canExport={false}
    />,
  );
  fireEvent.pointerDown(
    screen.getByRole("button", { name: `Acciones de ${guest.fullName}` }),
    { button: 0 },
  );
}

describe("listado de huéspedes: carpeta completa", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("RF-DOC-02: sin epicrisis anuladas ni adjuntos, la fila abre la carpeta en una pestaña nueva sin preguntar", async () => {
    const openWindow = vi.spyOn(window, "open").mockReturnValue(null);
    renderTable();

    fireEvent.click(screen.getByRole("menuitem", { name: "Imprimir carpeta" }));

    await waitFor(() =>
      expect(openWindow).toHaveBeenCalledWith(
        `/huespedes/${GUEST.id}/carpeta`,
        "_blank",
        "noopener",
      ),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("RF-DOC-02: con adjuntos, la fila pregunta antes de abrir la carpeta", async () => {
    const openWindow = vi.spyOn(window, "open").mockReturnValue(null);
    const loadFolderPrintOptions = loadOptionsWith({
      annulledEpicrises: [],
      attachments: [
        {
          id: "00000000-0000-4000-8000-000000000031",
          label: "informe.pdf · Entrevista de admisión · Subido el 02/11/2026",
          unprintableReason: null,
        },
      ],
    });
    renderTable({ loadFolderPrintOptions });

    fireEvent.click(screen.getByRole("menuitem", { name: "Imprimir carpeta" }));

    expect(
      await screen.findByRole("dialog", { name: "Imprimir carpeta" }),
    ).toBeVisible();
    expect(loadFolderPrintOptions).toHaveBeenCalledWith(GUEST.id);
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("RF-DOC-02: si no puede preparar las opciones, avisa y no abre la carpeta", async () => {
    const openWindow = vi.spyOn(window, "open").mockReturnValue(null);
    renderTable({
      loadFolderPrintOptions: vi.fn(async () => ({
        status: "rejected" as const,
        message:
          "No encontramos este huésped. Volvé a Internaciones y buscalo de nuevo.",
      })),
    });

    fireEvent.click(screen.getByRole("menuitem", { name: "Imprimir carpeta" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "No encontramos este huésped. Volvé a Internaciones y buscalo de nuevo.",
      ),
    );
    expect(openWindow).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("RF-DOC-02: también la ofrece con la epicrisis activa, cuando ya no se puede editar", () => {
    renderTable({ guest: { ...GUEST, isClosed: true } });

    expect(
      screen.getByRole("menuitem", { name: "Imprimir carpeta" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("menuitem", { name: "Editar" }),
    ).not.toBeInTheDocument();
  });

  it("RN-14: sin permiso de imprimir carpetas, la fila no la ofrece", () => {
    renderTable({ canPrintFolder: false });

    expect(screen.getByRole("menuitem", { name: "Ver huésped" })).toBeVisible();
    expect(
      screen.queryByRole("menuitem", { name: "Imprimir carpeta" }),
    ).not.toBeInTheDocument();
  });
});
