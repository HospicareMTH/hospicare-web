import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_GUEST_SORT } from "../schemas";
import type { GuestListItem } from "../service";
import { GuestsTable } from "./guests-table";

vi.mock("next/navigation", () => ({
  usePathname: () => "/huespedes",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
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

function renderTable({
  guest = GUEST,
  canPrintFolder = true,
}: { guest?: GuestListItem; canPrintFolder?: boolean } = {}) {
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

  it("RF-DOC-02: con permiso, la fila ofrece imprimir la carpeta en una pestaña nueva", () => {
    const openWindow = vi.spyOn(window, "open").mockReturnValue(null);
    renderTable();

    fireEvent.click(screen.getByRole("menuitem", { name: "Imprimir carpeta" }));

    expect(openWindow).toHaveBeenCalledWith(
      `/huespedes/${GUEST.id}/carpeta`,
      "_blank",
      "noopener",
    );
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
