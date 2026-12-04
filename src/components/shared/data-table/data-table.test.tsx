import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DataTable, type DataTableColumn } from "./data-table";
import type { TableFilter } from "./filter-select";

const push = vi.fn();
const searchParams = vi.hoisted(() => ({ value: "" }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/usuarios",
  useSearchParams: () => new URLSearchParams(searchParams.value),
  useRouter: () => ({ push }),
}));
vi.mock("next/form", () => ({
  default: (props: ComponentProps<"form">) => <form {...props} />,
}));

type Person = { id: string; name: string; email: string };
type PersonSortKey = "name";

const COLUMNS: DataTableColumn<Person, PersonSortKey>[] = [
  {
    id: "name",
    label: "Nombre",
    sortKey: "name",
    canHide: false,
    cell: (person) => person.name,
  },
  { id: "email", label: "Correo", cell: (person) => person.email },
];

const PEOPLE: Person[] = [
  { id: "1", name: "Ana Ficticia", email: "ana@hospicare.test" },
  { id: "2", name: "Beto Ficticio", email: "beto@hospicare.test" },
];

function buildRoleFilter(value: string | null): TableFilter {
  return {
    label: "Filtrar por rol",
    allLabel: "Todos los roles",
    parameter: "rol",
    value,
    options: [{ value: "medico", label: "Médico" }],
  };
}

function renderTable({
  filters = undefined as TableFilter[] | undefined,
  search = "",
  page = 1,
  pageCount = 1,
  hiddenColumns = [] as string[],
  onHiddenColumnsChange = vi.fn(),
  onOpenRow = undefined as ((person: Person) => void) | undefined,
  getRowClassName = undefined as
    | ((person: Person) => string | undefined)
    | undefined,
} = {}) {
  render(
    <DataTable
      columns={COLUMNS}
      page={{
        items: PEOPLE,
        totalCount: PEOPLE.length,
        page,
        pageCount,
        pageSize: 50,
      }}
      query={{
        search,
        sort: { key: "name", isDescending: false },
        page,
        pageSize: 50,
      }}
      defaultSort={{ key: "name", isDescending: false }}
      searchLabel="Buscar personas"
      filters={filters}
      emptyMessage="No hay personas."
      totalLabel="2 personas"
      paginationLabel="Páginas de personas"
      getRowActions={() => []}
      getActionsLabel={(person) => `Acciones de ${person.name}`}
      onOpenRow={onOpenRow}
      getRowClassName={getRowClassName}
      hiddenColumns={hiddenColumns}
      onHiddenColumnsChange={onHiddenColumnsChange}
    />,
  );
  return { onHiddenColumnsChange };
}

describe("DataTable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchParams.value = "";
  });

  it("RNF-27: cada fila puede llevar su propia clase", () => {
    renderTable({
      getRowClassName: (person) =>
        person.id === "1" ? "bg-section-green/10" : undefined,
    });

    expect(screen.getByRole("row", { name: /Ana Ficticia/ })).toHaveClass(
      "bg-section-green/10",
    );
    expect(
      screen.getByRole("row", { name: /Beto Ficticio/ }),
    ).not.toHaveClass("bg-section-green/10");
  });

  it("RF-TAB-06: respeta las columnas ocultas guardadas", () => {
    renderTable({ hiddenColumns: ["email"] });

    expect(
      screen.queryByRole("columnheader", { name: "Correo" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("ana@hospicare.test")).not.toBeInTheDocument();
  });

  it("RF-TAB-06: ocultar una columna la saca de la tabla y avisa para guardarla", () => {
    const { onHiddenColumnsChange } = renderTable();

    fireEvent.pointerDown(screen.getByRole("button", { name: "Columnas" }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Correo" }));

    expect(onHiddenColumnsChange).toHaveBeenCalledWith(["email"]);
    expect(
      screen.queryByRole("columnheader", { name: "Correo" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitemcheckbox", { name: "Nombre" }),
    ).not.toBeInTheDocument();
  });

  it("RF-TAB-01: borra la búsqueda con su propio botón", () => {
    searchParams.value = "buscar=ana&pagina=2";
    renderTable({ search: "ana" });

    fireEvent.click(screen.getByRole("button", { name: "Borrar la búsqueda" }));

    expect(push).toHaveBeenCalledWith("/admin/usuarios");
    expect(
      screen.getByRole("searchbox", { name: "Buscar personas" }),
    ).toHaveValue("");
  });

  it("RF-TAB-01: pagina con enlaces y conserva los filtros", () => {
    searchParams.value = "buscar=ana";
    renderTable({ page: 2, pageCount: 3 });

    const pagination = screen.getByRole("navigation", {
      name: "Páginas de personas",
    });
    expect(
      within(pagination).getByRole("link", { name: "Ir a la página anterior" }),
    ).toHaveAttribute("href", "/admin/usuarios?buscar=ana");
    expect(
      within(pagination).getByRole("link", { name: "Página 3" }),
    ).toHaveAttribute("href", "/admin/usuarios?buscar=ana&pagina=3");
    expect(
      within(pagination).getByRole("link", { name: "Página 2" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("RF-TAB-04: doble clic abre el registro de la fila", () => {
    const onOpenRow = vi.fn();
    renderTable({ onOpenRow });

    fireEvent.doubleClick(screen.getByRole("row", { name: /Beto Ficticio/ }));

    expect(onOpenRow).toHaveBeenCalledWith(PEOPLE[1]);
  });

  it("RF-TAB-04: con el teclado, Enter sobre la fila la abre", () => {
    const onOpenRow = vi.fn();
    renderTable({ onOpenRow });
    const row = screen.getByRole("row", { name: /Ana Ficticia/ });

    fireEvent.focus(row);
    fireEvent.keyDown(row, { key: "Enter" });

    expect(row).toHaveAttribute("aria-selected", "true");
    expect(onOpenRow).toHaveBeenCalledWith(PEOPLE[0]);
  });

  it("RF-TAB-04: sin detalle, la fila no se abre ni recibe foco", () => {
    renderTable();

    expect(
      screen.getByRole("row", { name: /Ana Ficticia/ }),
    ).not.toHaveAttribute("tabindex");
  });

  it("RF-TAB-01: sin filtros no muestra el botón Filtros", () => {
    renderTable();

    expect(
      screen.queryByRole("button", { name: /^Filtros/ }),
    ).not.toBeInTheDocument();
  });

  it("RF-TAB-01: los filtros y las columnas solo están dentro de la ventana Filtros", () => {
    renderTable({ filters: [buildRoleFilter(null)] });

    expect(
      screen.queryByRole("combobox", { name: "Filtrar por rol" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Columnas" }),
    ).not.toBeInTheDocument();
  });

  it("RF-TAB-01: el botón Filtros anuncia cuántos filtros están activos", () => {
    searchParams.value = "rol=medico";
    renderTable({ filters: [buildRoleFilter("medico")] });

    expect(
      screen.getByRole("button", { name: "Filtros, 1 activo" }),
    ).toBeInTheDocument();
  });

  it("RF-TAB-01: la ventana muestra cada filtro con su rótulo y las columnas visibles", () => {
    const { onHiddenColumnsChange } = renderTable({
      filters: [buildRoleFilter(null)],
    });

    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    const dialog = screen.getByRole("dialog", { name: "Filtros y columnas" });
    expect(
      within(dialog).getByLabelText("Filtrar por rol", { selector: "button" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Quitar filtros" }),
    ).toBeDisabled();

    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Correo" }));

    expect(onHiddenColumnsChange).toHaveBeenCalledWith(["email"]);
  });

  it("RF-TAB-01: Quitar filtros conserva la búsqueda y vuelve a la primera página", () => {
    searchParams.value = "buscar=ana&rol=medico&pagina=2";
    renderTable({ search: "ana", filters: [buildRoleFilter("medico")] });

    fireEvent.click(screen.getByRole("button", { name: "Filtros, 1 activo" }));
    fireEvent.click(screen.getByRole("button", { name: "Quitar filtros" }));

    expect(push).toHaveBeenCalledWith("/admin/usuarios?buscar=ana");
  });
});
