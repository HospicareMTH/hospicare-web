import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAfterSaveTask } from "@/components/shared/after-save-tasks";
import type { CatalogFieldData } from "@/modules/catalogs";

import {
  createPhysicalEvaluationAction,
  updatePhysicalEvaluationAction,
} from "../actions";
import {
  buildEmptyPhysicalEvaluation,
  mapPhysicalEvaluationCatalogFields,
  type PhysicalEvaluationInput,
} from "../schemas";
import { PhysicalEvaluationForm } from "./physical-evaluation-form";

const push = vi.fn();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push, bfcacheId: "visita-de-prueba" }),
}));
vi.mock("../actions", () => ({
  createPhysicalEvaluationAction: vi.fn(),
  updatePhysicalEvaluationAction: vi.fn(),
}));
vi.mock("@/modules/catalogs/actions", () => ({
  createCatalogOptionAction: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const GUEST_ID = "00000000-0000-4000-8000-000000000001";
const NEUROLOGICAL_LESION_ID = "00000000-0000-4000-8000-000000000002";
const CANCEL_HREF = `/huespedes/${GUEST_ID}?pestana=evaluaciones`;
const VIEW_HREF = `/huespedes/${GUEST_ID}/evaluacion-fisica`;
const TODAY = "2026-11-24";
const SAVED_EVALUATION_ID = "00000000-0000-4000-8000-000000000301";
const VERSION = "2026-11-24T12:00:00.000Z";

function RegisteredTask({
  hasProblems,
  run,
}: {
  hasProblems: boolean;
  run: (savedRecordId: string) => Promise<void>;
}) {
  useAfterSaveTask({ hasProblems, run });
  return null;
}

const CATALOG_FIELDS = mapPhysicalEvaluationCatalogFields(
  (field): CatalogFieldData => ({
    catalog: "ambulation_cause",
    options:
      field === "ambulationCauseOptionId"
        ? [
            {
              id: NEUROLOGICAL_LESION_ID,
              label: "Lesión neurológica",
              isActive: true,
            },
          ]
        : [],
    canCreate: false,
  }),
);

function renderForm(
  initialEvaluation: PhysicalEvaluationInput = buildEmptyPhysicalEvaluation(
    TODAY,
  ),
) {
  render(
    <PhysicalEvaluationForm
      guestId={GUEST_ID}
      mode={{ kind: "create" }}
      initialEvaluation={initialEvaluation}
      catalogs={{
        fields: CATALOG_FIELDS,
        neurologicalLesionCauseOptionId: NEUROLOGICAL_LESION_ID,
      }}
      today={TODAY}
      cancelHref={CANCEL_HREF}
    />,
  );
}

function scoreGroup(symptom: string) {
  return screen.getByRole("radiogroup", { name: symptom });
}

describe("PhysicalEvaluationForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-FIS-01: la ESAS empieza sin puntajes y el dolor pide sus datos recién con puntaje mayor que 0", () => {
    renderForm();

    expect(
      within(scoreGroup("Dolor"))
        .getAllByRole("radio")
        .filter((option) => option.getAttribute("aria-checked") === "true"),
    ).toHaveLength(0);
    expect(within(scoreGroup("Dolor")).getAllByRole("radio")).toHaveLength(11);
    expect(
      screen.getByText(
        "Se completa cuando el dolor de la ESAS es mayor que 0.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Causa" })).toBeNull();

    fireEvent.click(
      within(scoreGroup("Dolor")).getByRole("radio", { name: "6, Bastante" }),
    );

    expect(screen.getByRole("textbox", { name: "Causa" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Tipo" })).toBeInTheDocument();
  });

  it("RF-FIS-01: pide el detalle solo con la causa Lesión neurológica", () => {
    renderForm({
      ...buildEmptyPhysicalEvaluation(TODAY),
      ambulationCauseOptionId: NEUROLOGICAL_LESION_ID,
    });

    expect(
      screen.getByRole("textbox", { name: "Detalle de la lesión neurológica" }),
    ).toBeInTheDocument();
  });

  it("RF-FIS-01: con úlceras por presión pide el estadio y el lugar", () => {
    renderForm();
    expect(screen.queryByRole("radiogroup", { name: "Estadio" })).toBeNull();

    fireEvent.click(
      within(
        screen.getByRole("radiogroup", { name: "Úlceras por presión" }),
      ).getByRole("radio", { name: "Sí" }),
    );

    expect(
      within(screen.getByRole("radiogroup", { name: "Estadio" })).getAllByRole(
        "radio",
      ),
    ).toHaveLength(4);
    expect(
      screen.getByRole("textbox", { name: "Lugar de las úlceras" }),
    ).toBeInTheDocument();
  });

  it("RN-13: muestra los errores junto a cada campo y no sale de la pantalla", async () => {
    vi.mocked(createPhysicalEvaluationAction).mockResolvedValue({
      status: "invalid",
      fieldErrors: { painScore: ["Elegí un puntaje de 0 a 10."] },
    });
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Guardar evaluación" }));

    expect(
      await screen.findByText("Elegí un puntaje de 0 a 10."),
    ).toBeInTheDocument();
    expect(scoreGroup("Dolor")).toHaveAttribute("aria-invalid", "true");
    expect(toast.error).toHaveBeenCalledWith(
      "Hay datos para corregir. Revisá los campos marcados.",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("RF-FIS-01: al guardar informa y abre la evaluación en solo lectura", async () => {
    vi.mocked(createPhysicalEvaluationAction).mockResolvedValue({
      status: "success",
      physicalEvaluationId: SAVED_EVALUATION_ID,
    });
    renderForm();

    fireEvent.click(
      within(scoreGroup("Náuseas")).getByRole("radio", { name: "4, Poco" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar evaluación" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith(VIEW_HREF);
    });
    expect(createPhysicalEvaluationAction).toHaveBeenCalledWith(GUEST_ID, {
      ...buildEmptyPhysicalEvaluation(TODAY),
      nauseaScore: 4,
    });
    expect(toast.success).toHaveBeenCalledWith(
      "Evaluación física de ingreso cargada.",
    );
    expect(updatePhysicalEvaluationAction).not.toHaveBeenCalled();
  });

  it("RF-FIS-02: la vista muestra el mismo formulario en solo lectura, sin guardar", () => {
    render(
      <PhysicalEvaluationForm
        guestId={GUEST_ID}
        mode={{ kind: "view", version: "version-ficticia" }}
        initialEvaluation={{
          ...buildEmptyPhysicalEvaluation(TODAY),
          painScore: 0,
          nauseaScore: 4,
        }}
        catalogs={{
          fields: CATALOG_FIELDS,
          neurologicalLesionCauseOptionId: NEUROLOGICAL_LESION_ID,
        }}
        today={TODAY}
        cancelHref={CANCEL_HREF}
      />,
    );

    expect(
      within(scoreGroup("Náuseas")).getByRole("radio", { name: "4, Poco" }),
    ).toBeChecked();
    expect(scoreGroup("Náuseas")).toHaveAttribute("aria-readonly", "true");
    expect(
      screen.getByRole("textbox", { name: "Frecuencia cardíaca" }),
    ).toHaveAttribute("readonly");
    expect(
      screen.getByRole("textbox", { name: "Frecuencia cardíaca" }),
    ).toHaveAttribute("placeholder", "Sin cargar");
    expect(screen.getByText("Sin dolor en la ESAS.")).toBeInTheDocument();
    expect(
      screen.queryByText(/Elegí para cada síntoma un puntaje/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Guardar/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Cancelar" }),
    ).not.toBeInTheDocument();
  });

  function renderFormWithTask(
    mode: Parameters<typeof PhysicalEvaluationForm>[0]["mode"],
    task: {
      hasProblems: boolean;
      run: (savedRecordId: string) => Promise<void>;
    },
  ) {
    render(
      <PhysicalEvaluationForm
        guestId={GUEST_ID}
        mode={mode}
        initialEvaluation={{
          ...buildEmptyPhysicalEvaluation(TODAY),
          painScore: 0,
        }}
        catalogs={{
          fields: CATALOG_FIELDS,
          neurologicalLesionCauseOptionId: NEUROLOGICAL_LESION_ID,
        }}
        today={TODAY}
        cancelHref={CANCEL_HREF}
        attachments={<RegisteredTask {...task} />}
      />,
    );
  }

  it("RF-ADJ-01: si el guardado falla, los adjuntos no se suben", async () => {
    vi.mocked(createPhysicalEvaluationAction).mockResolvedValue({
      status: "rejected",
      message: "Motivo ficticio del rechazo.",
    });
    const run = vi.fn().mockResolvedValue(undefined);
    renderFormWithTask({ kind: "create" }, { hasProblems: false, run });

    fireEvent.click(screen.getByRole("button", { name: "Guardar evaluación" }));

    await waitFor(() => {
      expect(createPhysicalEvaluationAction).toHaveBeenCalled();
    });
    expect(run).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("RF-ADJ-01: al cargarla, los adjuntos se suben a la evaluación guardada antes de abrirla", async () => {
    vi.mocked(createPhysicalEvaluationAction).mockResolvedValue({
      status: "success",
      physicalEvaluationId: SAVED_EVALUATION_ID,
    });
    const run = vi.fn().mockResolvedValue(undefined);
    renderFormWithTask({ kind: "create" }, { hasProblems: false, run });

    fireEvent.click(screen.getByRole("button", { name: "Guardar evaluación" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith(VIEW_HREF));
    expect(run).toHaveBeenCalledWith(SAVED_EVALUATION_ID);
    expect(run.mock.invocationCallOrder[0]).toBeLessThan(
      push.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("RF-ADJ-01, RF-ADJ-03: al modificarla, los adjuntos se aplican a la misma evaluación", async () => {
    vi.mocked(updatePhysicalEvaluationAction).mockResolvedValue({
      status: "success",
    });
    const run = vi.fn().mockResolvedValue(undefined);
    renderFormWithTask(
      {
        kind: "update",
        physicalEvaluationId: SAVED_EVALUATION_ID,
        version: VERSION,
      },
      { hasProblems: false, run },
    );

    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith(VIEW_HREF));
    expect(updatePhysicalEvaluationAction).toHaveBeenCalledWith(
      GUEST_ID,
      VERSION,
      expect.objectContaining({ painScore: 0 }),
    );
    expect(run).toHaveBeenCalledWith(SAVED_EVALUATION_ID);
  });

  it("RF-ADJ-01: con un adjunto por corregir no guarda", () => {
    const run = vi.fn().mockResolvedValue(undefined);
    renderFormWithTask({ kind: "create" }, { hasProblems: true, run });

    fireEvent.click(screen.getByRole("button", { name: "Guardar evaluación" }));

    expect(createPhysicalEvaluationAction).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "Hay datos para corregir. Revisá los campos marcados.",
    );
    expect(run).not.toHaveBeenCalled();
  });
});
