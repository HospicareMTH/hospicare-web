import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CatalogFieldData, CatalogKey } from "@/modules/catalogs";

import { issueEpicrisisAction, updateEpicrisisAction } from "../actions";
import type { EpicrisisInput } from "../schemas";
import type {
  EpicrisisEditForm,
  EpicrisisIssuanceForm,
  EpicrisisViewForm,
} from "../service";
import { EpicrisisForm } from "./epicrisis-form";

const push = vi.fn();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push, bfcacheId: "visita-de-prueba" }),
}));
vi.mock("../actions", () => ({
  issueEpicrisisAction: vi.fn(),
  updateEpicrisisAction: vi.fn(),
}));
vi.mock("@/modules/catalogs/actions", () => ({
  createCatalogOptionAction: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const GUEST_ID = "00000000-0000-4000-8000-000000000001";
const EPICRISIS_ID = "00000000-0000-4000-8000-000000000009";

function emptyCatalog(catalog: CatalogKey): CatalogFieldData {
  return { catalog, options: [], canCreate: false };
}

const PREFILL: EpicrisisInput = {
  reason: "",
  deathPlace: "",
  deathPlaceDetail: "",
  careStartDate: "2026-11-12",
  careEndDate: "2026-11-20",
  healthInsuranceOptionId: "",
  oncologicalDisease: "Cáncer de pulmón",
  metastasis: "",
  nonOncologicalDisease: "",
  diagnosisAwareness: "",
  hasLostFollowUp: false,
  hasConsultation: false,
  specialist: "",
  hasMultifamilyMeetings: false,
  hasFamilyMeeting: false,
  coordinator: "",
  hasSpiritualAssistance: false,
  spiritualAssistant: "",
  hasPsychologicalAssistance: false,
  psychologicalAssistant: "",
  hasOpioidTreatment: false,
  opioidType: "",
  opioidDemo: "",
  opioidRoute: "",
  hasMedicalEmergency: false,
  hasHomeNursing: false,
  hasFamilyCare: false,
  hasPermanentNursing: false,
  permanentNursingTime: "",
  hasOxygen: false,
  hasSecretionAspiration: false,
  hasOrthopedicBed: false,
  hasAirMattress: false,
  hydrationRoute: "",
  hasSedation: false,
  sedationMedicationOptionIds: [],
  sedationReasonOptionIds: [],
  sedationReasonOtherDetail: "",
  comment: "",
};

const FORM: EpicrisisIssuanceForm = {
  guest: {
    id: GUEST_ID,
    fullName: "Persona Ficticia",
    dni: "11222333",
    birthDate: "1950-11-21",
  },
  initialEpicrisis: PREFILL,
  catalogs: {
    healthInsurance: emptyCatalog("health_insurance"),
    sedationMedication: emptyCatalog("epicrisis_sedation_medication"),
    sedationReason: emptyCatalog("epicrisis_sedation_reason"),
  },
  sedationReasonOtherOptionId: null,
  editWindow: { mode: "duration", amount: 24, unit: "hours" },
  editWindowLabel: "24 horas",
  today: "2026-11-25",
};

const VERSION = "2026-11-20T12:00:00.000Z";

const EDIT_FORM: EpicrisisEditForm = {
  guest: FORM.guest,
  initialEpicrisis: {
    ...PREFILL,
    reason: "discharge",
    diagnosisAwareness: "aware",
    hydrationRoute: "oral",
  },
  catalogs: FORM.catalogs,
  sedationReasonOtherOptionId: null,
  today: FORM.today,
  epicrisisId: EPICRISIS_ID,
  version: VERSION,
};

const HEALTH_INSURANCE_ID = "00000000-0000-4000-8000-000000000021";
const MEDICATION_ID = "00000000-0000-4000-8000-000000000022";

const VIEW_FORM: EpicrisisViewForm = {
  guest: FORM.guest,
  initialEpicrisis: {
    ...EDIT_FORM.initialEpicrisis,
    healthInsuranceOptionId: HEALTH_INSURANCE_ID,
    hasSedation: true,
    sedationMedicationOptionIds: [MEDICATION_ID],
  },
  catalogs: {
    healthInsurance: {
      catalog: "health_insurance",
      options: [
        {
          id: HEALTH_INSURANCE_ID,
          label: "Obra Social Ficticia",
          isActive: true,
        },
      ],
      canCreate: false,
    },
    sedationMedication: {
      catalog: "epicrisis_sedation_medication",
      options: [{ id: MEDICATION_ID, label: "Midazolam", isActive: true }],
      canCreate: false,
    },
    sedationReason: emptyCatalog("epicrisis_sedation_reason"),
  },
  sedationReasonOtherOptionId: null,
  today: FORM.today,
  version: VERSION,
};

function valueOf(label: string): HTMLElement {
  const term = screen.getByText(label, { selector: "dt" });
  const value = term.nextElementSibling;
  if (!(value instanceof HTMLElement)) {
    throw new Error(`No hay valor para ${label}.`);
  }
  return value;
}

function openSection(sectionLabel: string) {
  fireEvent.click(screen.getByRole("tab", { name: sectionLabel }));
}

function choose(groupName: string, optionName: string) {
  fireEvent.click(
    within(screen.getByRole("radiogroup", { name: groupName })).getByRole(
      "radio",
      { name: optionName },
    ),
  );
}

describe("EpicrisisForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-EPI-04: muestra la edad al fin de atención y la recalcula al cambiar la fecha", () => {
    render(<EpicrisisForm mode={{ kind: "issue", form: FORM }} />);

    expect(valueOf("Edad al fin de atención")).toHaveTextContent("75 años");

    fireEvent.change(screen.getByRole("textbox", { name: /Fin de atención/ }), {
      target: { value: "21/11/2026" },
    });

    expect(valueOf("Edad al fin de atención")).toHaveTextContent("76 años");
  });

  it("RN-13: el lugar de fallecimiento aparece solo con motivo Fallecimiento", () => {
    render(<EpicrisisForm mode={{ kind: "issue", form: FORM }} />);

    expect(
      screen.queryByRole("radiogroup", { name: "Lugar de fallecimiento" }),
    ).toBeNull();

    choose("Motivo", "Fallecimiento");

    expect(
      screen.getByRole("radiogroup", { name: "Lugar de fallecimiento" }),
    ).toBeInTheDocument();
  });

  it("RF-EPI-02: antes de emitir avisa que el registro se cierra y el plazo para corregirla", () => {
    render(<EpicrisisForm mode={{ kind: "issue", form: FORM }} />);

    fireEvent.click(screen.getByRole("button", { name: "Emitir epicrisis" }));

    const dialog = screen.getByRole("alertdialog", {
      name: "¿Emitir la epicrisis de Persona Ficticia?",
    });
    expect(dialog).toHaveTextContent(
      "El registro del huésped queda cerrado: no se van a poder cambiar sus datos, su admisión, sus evaluaciones, sus evoluciones, sus indicaciones ni sus reuniones de equipo.",
    );
    expect(dialog).toHaveTextContent(
      "Vas a poder corregirla o anularla durante 24 horas.",
    );
    expect(issueEpicrisisAction).not.toHaveBeenCalled();
  });

  it("RF-EPI-11: con datos para corregir conserva lo escrito y marca la sección", async () => {
    vi.mocked(issueEpicrisisAction).mockResolvedValue({
      status: "invalid",
      fieldErrors: {
        diagnosisAwareness: ["Elegí qué conoce del diagnóstico."],
      },
    });
    render(<EpicrisisForm mode={{ kind: "issue", form: FORM }} />);
    choose("Motivo", "Alta");

    fireEvent.click(screen.getByRole("button", { name: "Emitir epicrisis" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Emitir epicrisis",
      }),
    );

    expect(
      await screen.findByText("Elegí qué conoce del diagnóstico."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", {
        name: "Diagnóstico y seguimiento, tiene datos para corregir",
      }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("textbox", { name: "Enfermedad oncológica" }),
    ).toHaveValue("Cáncer de pulmón");
    expect(toast.error).toHaveBeenCalledWith(
      "Hay datos para corregir. Revisá las secciones marcadas.",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("RF-EPI-02: al emitir lleva al detalle de la epicrisis", async () => {
    vi.mocked(issueEpicrisisAction).mockResolvedValue({
      status: "success",
      epicrisisId: EPICRISIS_ID,
      wasIssued: true,
    });
    render(<EpicrisisForm mode={{ kind: "issue", form: FORM }} />);

    fireEvent.click(screen.getByRole("button", { name: "Emitir epicrisis" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Emitir epicrisis",
      }),
    );

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith(`/epicrisis/${EPICRISIS_ID}`);
    });
    expect(toast.success).toHaveBeenCalledWith("Emitiste la epicrisis.");
  });

  it("RF-EPI-08: al editar guarda sin pedir confirmación y vuelve al detalle", async () => {
    vi.mocked(updateEpicrisisAction).mockResolvedValue({ status: "success" });
    render(<EpicrisisForm mode={{ kind: "edit", form: EDIT_FORM }} />);

    expect(screen.getByRole("link", { name: "Cancelar" })).toHaveAttribute(
      "href",
      `/epicrisis/${EPICRISIS_ID}`,
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith(`/epicrisis/${EPICRISIS_ID}`);
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(updateEpicrisisAction).toHaveBeenCalledWith(
      EPICRISIS_ID,
      VERSION,
      EDIT_FORM.initialEpicrisis,
    );
    expect(issueEpicrisisAction).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(
      "Guardaste los cambios de la epicrisis.",
    );
  });

  it("RF-EPI-08: si el servidor rechaza el cambio, lo avisa y se queda en el formulario", async () => {
    vi.mocked(updateEpicrisisAction).mockResolvedValue({
      status: "rejected",
      message: "Ya pasó el plazo para modificar esta epicrisis: quedó firme.",
    });
    render(<EpicrisisForm mode={{ kind: "edit", form: EDIT_FORM }} />);

    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Ya pasó el plazo para modificar esta epicrisis: quedó firme.",
      );
    });
    expect(push).not.toHaveBeenCalled();
  });

  it("RF-EPI-05: muestra los días de seguimiento y los recalcula al cambiar las fechas", () => {
    render(<EpicrisisForm mode={{ kind: "issue", form: FORM }} />);
    const careEndDate = screen.getByRole("textbox", {
      name: /Fin de atención/,
    });

    expect(valueOf("Días de seguimiento")).toHaveTextContent("8 días");

    fireEvent.change(careEndDate, { target: { value: "13/11/2026" } });
    expect(valueOf("Días de seguimiento")).toHaveTextContent("1 día");

    fireEvent.change(careEndDate, { target: { value: "10/11/2026" } });
    expect(valueOf("Días de seguimiento")).toHaveTextContent("Sin cargar");
  });

  it("RF-EPI-01: al ver, muestra el mismo formulario en solo lectura y solo permite volver al listado", () => {
    render(<EpicrisisForm mode={{ kind: "view", form: VIEW_FORM }} />);

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Cierre",
      "Diagnóstico y seguimiento",
      "Familia y acompañamiento",
      "Tratamiento y soporte domiciliario",
      "Sedación y comentario",
    ]);
    expect(valueOf("Días de seguimiento")).toHaveTextContent("8 días");
    expect(screen.queryByText("*")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Guardar cambios" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Emitir epicrisis" }),
    ).toBeNull();
    expect(
      screen.getByRole("link", { name: "Volver a Epicrisis" }),
    ).toHaveAttribute("href", "/epicrisis");

    openSection("Diagnóstico y seguimiento");

    expect(
      screen.getByRole("textbox", { name: "Enfermedad oncológica" }),
    ).toHaveAttribute("readonly");
    expect(
      screen.getByRole("textbox", { name: "Enfermedad oncológica" }),
    ).toHaveValue("Cáncer de pulmón");
    expect(screen.getByRole("textbox", { name: "Metástasis" })).toHaveAttribute(
      "placeholder",
      "Sin cargar",
    );
  });

  it("14.3: al ver, muestra las opciones de catálogo con el texto guardado", () => {
    render(<EpicrisisForm mode={{ kind: "view", form: VIEW_FORM }} />);

    expect(screen.getByRole("textbox", { name: "Obra social" })).toHaveValue(
      "Obra Social Ficticia",
    );

    openSection("Sedación y comentario");

    expect(screen.getByRole("textbox", { name: "Medicación" })).toHaveValue(
      "Midazolam",
    );
  });
});
