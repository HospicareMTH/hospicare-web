import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { HomeOverview } from "../service";
import { HomeView } from "./home-view";
import { SAVE_HOME_VIEW_FAILED_MESSAGE } from "./save-home-view-preference";

const { refresh, saveAction, toastError } = vi.hoisted(() => ({
  refresh: vi.fn(),
  saveAction: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  unstable_rethrow: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error: toastError } }));
vi.mock("../actions", () => ({ saveHomeViewPreferenceAction: saveAction }));

const WINDOW_DATES = [
  "2026-11-18",
  "2026-11-19",
  "2026-11-20",
  "2026-11-21",
  "2026-11-22",
  "2026-11-23",
  "2026-11-24",
];

function buildOverview(overrides: Partial<HomeOverview> = {}): HomeOverview {
  return {
    availableBlocks: [
      "weekly_activity",
      "guests_in_care",
      "pending_interviews",
    ],
    preference: { hiddenBlocks: [], weeklyActivityView: "numbers" },
    weeklyActivity: {
      windowDates: WINDOW_DATES,
      series: [
        {
          kind: "dailyEvolutions",
          total: 22,
          dailyCounts: WINDOW_DATES.map((date) => ({ date, count: 3 })),
        },
      ],
    },
    guestsInCare: [
      {
        id: "huesped-ficticio",
        fullName: "Celia Ficticia",
        clinicalRecordNumber: 12,
        hospitalizationDate: "2026-11-24",
        daysInCare: 1,
      },
    ],
    pendingInterviews: [],
    canCreateInterview: true,
    canCreateGuest: false,
    ...overrides,
  };
}

function openPersonalizeMenu() {
  fireEvent.pointerDown(screen.getByRole("button", { name: "Personalizar" }), {
    button: 0,
    ctrlKey: false,
  });
}

function closePersonalizeMenu() {
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
}

describe("inicio: pantalla", () => {
  beforeEach(() => {
    refresh.mockReset();
    saveAction.mockReset();
    toastError.mockReset();
  });

  it("7.2, RF-DAS-04: muestra la actividad en números, los internados, la lista vacía y solo los accesos permitidos", () => {
    render(<HomeView overview={buildOverview()} />);

    expect(
      screen.getByRole("heading", { name: "Actividad de la semana" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Evoluciones")).toBeInTheDocument();
    expect(screen.getByText("22")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Celia Ficticia/ }),
    ).toHaveAttribute("href", "/huespedes/huesped-ficticio");
    expect(
      screen.getByText(
        "Historia clínica N.° 12 · 1 día · Ingresó el 24/11/2026",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No hay entrevistas esperando una decisión."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Nueva entrevista" }),
    ).toHaveAttribute("href", "/admisiones/nueva");
    expect(
      screen.queryByRole("link", { name: "Nuevo huésped" }),
    ).not.toBeInTheDocument();
  });

  it("CA-20: sin bloques permitidos avisa que no hay nada para mostrar", () => {
    render(
      <HomeView
        overview={buildOverview({
          availableBlocks: [],
          weeklyActivity: null,
          guestsInCare: null,
          pendingInterviews: null,
          canCreateInterview: false,
        })}
      />,
    );

    expect(
      screen.getByText(
        "No hay nada para mostrar en el inicio con tus permisos.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Personalizar" }),
    ).not.toBeInTheDocument();
  });

  it("RF-DAS-03: ocultar un bloque lo saca de la pantalla y guarda la elección", async () => {
    saveAction.mockResolvedValue({ status: "success" });
    render(<HomeView overview={buildOverview()} />);

    openPersonalizeMenu();
    fireEvent.click(
      screen.getByRole("menuitemcheckbox", { name: "Huéspedes internados" }),
    );
    closePersonalizeMenu();

    expect(
      screen.queryByRole("heading", { name: "Huéspedes internados" }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(saveAction).toHaveBeenCalledWith({
        hiddenBlocks: ["guests_in_care"],
        weeklyActivityView: "numbers",
      }),
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("RF-DAS-03: volver a mostrar un bloque oculto pide sus datos al servidor", async () => {
    saveAction.mockResolvedValue({ status: "success" });
    render(
      <HomeView
        overview={buildOverview({
          preference: {
            hiddenBlocks: ["guests_in_care"],
            weeklyActivityView: "numbers",
          },
          guestsInCare: null,
        })}
      />,
    );

    openPersonalizeMenu();
    fireEvent.click(
      screen.getByRole("menuitemcheckbox", { name: "Huéspedes internados" }),
    );
    closePersonalizeMenu();

    expect(screen.getByText("Cargando…")).toBeInTheDocument();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("RF-DAS-03: si no se pudo guardar, vuelve a la vista anterior y lo avisa", async () => {
    saveAction.mockResolvedValue({ status: "rejected", message: "Rechazado" });
    render(<HomeView overview={buildOverview()} />);

    openPersonalizeMenu();
    fireEvent.click(
      screen.getByRole("menuitemcheckbox", { name: "Huéspedes internados" }),
    );
    closePersonalizeMenu();

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(SAVE_HOME_VIEW_FAILED_MESSAGE),
    );
    expect(
      screen.getByRole("heading", { name: "Huéspedes internados" }),
    ).toBeInTheDocument();
  });

  it("RF-DAS-03: con todo oculto explica cómo volver a mostrarlo", () => {
    render(
      <HomeView
        overview={buildOverview({
          preference: {
            hiddenBlocks: [
              "weekly_activity",
              "guests_in_care",
              "pending_interviews",
            ],
            weeklyActivityView: "numbers",
          },
        })}
      />,
    );

    expect(
      screen.getByText(
        "Ocultaste todo el inicio. Usá «Personalizar» para volver a mostrar lo que necesites.",
      ),
    ).toBeInTheDocument();
  });
});
