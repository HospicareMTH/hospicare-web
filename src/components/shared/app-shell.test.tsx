import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell, TOGGLE_SIDEBAR_LABEL } from "./app-shell";
import {
  ADMISSIONS_DESTINATION,
  EPICRISES_DESTINATION,
  GUESTS_DESTINATION,
  HOME_DESTINATION,
  REPORTS_DESTINATION,
} from "./navigation";

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

function renderShell({ isSidebarOpenByDefault = true } = {}) {
  return render(
    <AppShell
      destinations={[
        HOME_DESTINATION,
        ADMISSIONS_DESTINATION,
        GUESTS_DESTINATION,
        EPICRISES_DESTINATION,
        REPORTS_DESTINATION,
      ]}
      isSidebarOpenByDefault={isSidebarOpenByDefault}
      search={null}
    >
      contenido
    </AppShell>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    navigation.pathname = "/";
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  it("RNF-25: el botón para contraer la barra lateral se anuncia en español", () => {
    renderShell();

    expect(
      screen.getAllByRole("button", { name: TOGGLE_SIDEBAR_LABEL }).length,
    ).toBeGreaterThan(0);
  });

  it("RNF-25: marca Inicio como destino actual en la barra lateral", () => {
    renderShell();

    const homeLinks = screen.getAllByRole("link", { name: "Inicio" });
    expect(
      homeLinks.some((link) => link.getAttribute("data-active") === "true"),
    ).toBe(true);
  });

  it("RNF-25: arranca contraída cuando la persona la dejó contraída", () => {
    const { container } = renderShell({ isSidebarOpenByDefault: false });

    expect(
      container.querySelector('[data-slot="sidebar"][data-state="collapsed"]'),
    ).not.toBeNull();
  });

  it("RNF-27: Admisiones lleva su verde en el ícono, el rótulo, el hover y el activo", () => {
    renderShell();

    const [sidebarLink] = screen.getAllByRole("link", { name: "Admisiones" });
    expect(sidebarLink?.className).toContain("text-section-green");
    expect(sidebarLink?.className).toContain("hover:bg-section-green/10");
    expect(sidebarLink?.className).toContain("data-active:bg-section-green/15");
  });

  it("RNF-27: un destino neutro conserva el acento de la pantalla", () => {
    renderShell();

    const [sidebarLink] = screen.getAllByRole("link", { name: "Reportes" });
    expect(sidebarLink?.className).not.toContain("text-section-");
    expect(sidebarLink?.className).toContain("data-active:text-primary");
  });

  it("RNF-27: las pantallas de Admisiones usan el tema verde", () => {
    navigation.pathname = "/admisiones/123/editar";
    const { container } = renderShell();

    expect(
      container
        .querySelector('[data-slot="sidebar-inset"]')
        ?.getAttribute("data-section-theme"),
    ).toBe("green");
  });

  it("RNF-27: Internaciones lleva su ocre en el ícono, el rótulo, el hover y el activo", () => {
    renderShell();

    const [sidebarLink] = screen.getAllByRole("link", {
      name: "Internaciones",
    });
    expect(sidebarLink?.className).toContain("text-section-ochre");
    expect(sidebarLink?.className).toContain("hover:bg-section-ochre/10");
    expect(sidebarLink?.className).toContain("data-active:bg-section-ochre/15");
  });

  it("RNF-27: las pantallas de Internaciones usan el tema ocre", () => {
    navigation.pathname = "/huespedes/123/evaluacion-fisica";
    const { container } = renderShell();

    expect(
      container
        .querySelector('[data-slot="sidebar-inset"]')
        ?.getAttribute("data-section-theme"),
    ).toBe("ochre");
  });

  it("RNF-27: Epicrisis lleva su ciruela en el ícono, el rótulo, el hover y el activo", () => {
    renderShell();

    const [sidebarLink] = screen.getAllByRole("link", { name: "Epicrisis" });
    expect(sidebarLink?.className).toContain("text-section-plum");
    expect(sidebarLink?.className).toContain("hover:bg-section-plum/10");
    expect(sidebarLink?.className).toContain("data-active:bg-section-plum/15");
  });

  it("RNF-27: las pantallas de Epicrisis usan el tema ciruela", () => {
    navigation.pathname = "/epicrisis/123/editar";
    const { container } = renderShell();

    expect(
      container
        .querySelector('[data-slot="sidebar-inset"]')
        ?.getAttribute("data-section-theme"),
    ).toBe("plum");
  });

  it("RNF-27: Inicio no aplica tema de sección", () => {
    const { container } = renderShell();

    expect(
      container
        .querySelector('[data-slot="sidebar-inset"]')
        ?.hasAttribute("data-section-theme"),
    ).toBe(false);
  });
});
