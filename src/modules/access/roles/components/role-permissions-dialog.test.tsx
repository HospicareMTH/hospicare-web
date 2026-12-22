import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Permission } from "../../permissions";
import { assignRolePermissionsAction } from "../actions";
import type { RoleListItem } from "../service";
import { RolePermissionsDialog } from "./role-permissions-dialog";

vi.mock("../actions", () => ({
  assignRolePermissionsAction: vi.fn(async () => ({ status: "success" })),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const ROLE: RoleListItem = {
  id: "00000000-0000-4000-8000-000000000041",
  name: "Enfermería",
  description: null,
  userCount: 0,
  isSystemRole: false,
  isSuperUserRole: false,
  permissions: ["guests.records.view"],
};

const HELD_PERMISSIONS: Permission[] = [
  "guests.records.view",
  "guests.daily_evolutions.view",
  "guests.daily_evolutions.create",
  "guests.daily_evolutions.update",
  "guests.daily_evolutions.annul",
  "documentation.app.view",
];

function renderDialog({
  role = ROLE,
  canAssignPermissions = true,
}: { role?: RoleListItem; canAssignPermissions?: boolean } = {}) {
  const onClose = vi.fn();
  render(
    <RolePermissionsDialog
      role={role}
      ownRoleId={null}
      heldPermissions={HELD_PERMISSIONS}
      canAssignPermissions={canAssignPermissions}
      onClose={onClose}
    />,
  );
  return { onClose };
}

function openModule(label: string) {
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(`^${label}`) }),
  );
}

describe("RF-ROL-06: ventana de permisos de un rol", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("RF-ROL-06: muestra los módulos a un costado con cuántos permisos tiene marcados", () => {
    renderDialog();

    const modules = screen.getByRole("navigation", { name: "Módulos" });
    expect(modules).toHaveTextContent("Internaciones1 de 28");
    expect(
      screen.getByRole("heading", { level: 3, name: "Admisiones" }),
    ).toBeVisible();
  });

  it("RF-ROL-06: al elegir un módulo muestra sus permisos con subtítulos", () => {
    renderDialog();

    openModule("Internaciones");

    expect(
      screen.getByRole("heading", { level: 3, name: "Internaciones" }),
    ).toBeVisible();
    expect(
      screen.getByRole("group", { name: "Evolución diaria" }),
    ).toBeVisible();
    expect(
      screen.getByRole("checkbox", { name: "Ver huéspedes" }),
    ).toBeChecked();
  });

  it("RF-ROL-06: «Todo el módulo» marca solo los permisos que se pueden otorgar", async () => {
    renderDialog();
    openModule("Manual de uso");

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Todo el módulo Manual de uso" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar permisos" }));

    await waitFor(() =>
      expect(assignRolePermissionsAction).toHaveBeenCalledWith(ROLE.id, [
        "guests.records.view",
        "documentation.app.view",
      ]),
    );
  });

  it("RF-ROL-06: el buscador encuentra permisos de cualquier módulo y se marcan ahí mismo", () => {
    renderDialog();

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Buscar permisos" }),
      {
        target: { value: "nota anular" },
      },
    );

    expect(
      screen.getByRole("heading", { level: 3, name: "Internaciones" }),
    ).toBeVisible();
    const annul = screen.getByRole("checkbox", { name: "Anular evoluciones" });
    fireEvent.click(annul);
    expect(annul).toBeChecked();
    expect(
      screen.queryByRole("checkbox", { name: "Ver huéspedes" }),
    ).not.toBeInTheDocument();
  });

  it("RF-ROL-06: sin coincidencias lo dice, y al elegir un módulo se borra la búsqueda", () => {
    renderDialog();
    const search = screen.getByRole("searchbox", { name: "Buscar permisos" });

    fireEvent.change(search, { target: { value: "xyz" } });
    expect(
      screen.getByText("Ningún permiso coincide con “xyz”."),
    ).toBeVisible();

    openModule("Epicrisis");
    expect(search).toHaveValue("");
    expect(
      screen.getByRole("heading", { level: 3, name: "Epicrisis" }),
    ).toBeVisible();
  });

  it("R-01: los permisos que no tenés aparecen deshabilitados", () => {
    renderDialog();
    openModule("Epicrisis");

    expect(
      screen.getByRole("checkbox", { name: "Ver epicrisis" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "Los permisos que no tenés aparecen deshabilitados: solo podés otorgar los tuyos.",
      ),
    ).toBeVisible();
  });

  it("RF-ROL-02: el Super user se muestra en solo lectura", () => {
    renderDialog({ role: { ...ROLE, isSuperUserRole: true } });

    expect(
      screen.getByText("El Super user siempre tiene todos los permisos."),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Guardar permisos" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeVisible();
  });
});
