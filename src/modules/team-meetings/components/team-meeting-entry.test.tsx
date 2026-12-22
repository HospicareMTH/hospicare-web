import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { addClarificationAction, updateTeamMeetingAction } from "../actions";
import {
  TeamMeetingEntry,
  type TeamMeetingEntryData,
} from "./team-meeting-entry";

vi.mock("../actions", () => ({
  addClarificationAction: vi.fn(),
  annulTeamMeetingAction: vi.fn(),
  updateTeamMeetingAction: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const MEETING: TeamMeetingEntryData = {
  id: "00000000-0000-4000-8000-000000000001",
  version: "2026-11-24T15:00:00.000Z",
  meetingDate: "2026-11-20",
  meetingDateLabel: "20/11/2026",
  text: "Se acordó reforzar el acompañamiento.",
  timeLabel: "24/11/2026 12:00",
  timeIso: "2026-11-24T15:00:00.000Z",
  authorLabel: "Ana Prueba",
  signature: "Enfermería",
  isLocked: false,
  editableUntilLabel: "25/11/2026 12:00",
  modifiedAtLabel: null,
  clarifications: [],
  canEdit: true,
  canAnnul: true,
  clarificationSignature: "Enfermería",
};

function renderEntry(overrides: Partial<TeamMeetingEntryData> = {}) {
  render(
    <ol>
      <TeamMeetingEntry
        meeting={{ ...MEETING, ...overrides }}
        today="2026-11-24"
      />
    </ol>,
  );
}

describe("TeamMeetingEntry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-REU-04: al autor dentro de la ventana le muestra hasta cuándo puede corregirla", () => {
    renderEntry();

    expect(
      screen.getByRole("heading", { name: "Reunión del 20/11/2026" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Podés corregirla hasta el 25/11/2026 12:00."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Bloqueada")).toBeNull();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anular" })).toBeInTheDocument();
  });

  it("CA-25, 8.2: bloqueada, solo ofrece agregar una nota aclaratoria", () => {
    renderEntry({
      isLocked: true,
      editableUntilLabel: null,
      canEdit: false,
      canAnnul: false,
      modifiedAtLabel: "24/11/2026 12:30",
    });

    expect(screen.getByText("Bloqueada")).toBeInTheDocument();
    expect(
      screen.getByText("Modificada el 24/11/2026 12:30."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Anular" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Agregar nota aclaratoria" }),
    ).toBeInTheDocument();
  });

  it("RF-REU-04: edita la fecha y el texto en el lugar y envía la versión", async () => {
    vi.mocked(updateTeamMeetingAction).mockResolvedValue({
      status: "success",
    });
    renderEntry();

    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const field = screen.getByRole("textbox", {
      name: "Resumen de la reunión",
    });
    expect(field).toHaveValue(MEETING.text);
    fireEvent.change(field, {
      target: { value: "Se acordó reforzar el acompañamiento nocturno." },
    });
    const dateField = screen.getByRole("textbox", {
      name: "Fecha de la reunión",
    });
    expect(dateField).toHaveValue("20/11/2026");
    fireEvent.change(dateField, { target: { value: "21/11/2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Guardaste los cambios.");
    });
    expect(updateTeamMeetingAction).toHaveBeenCalledWith(
      MEETING.id,
      MEETING.version,
      {
        meetingDate: "2026-11-21",
        text: "Se acordó reforzar el acompañamiento nocturno.",
      },
    );
  });

  it("RF-REU-05: la nota muestra la firma antes de guardar y se lista con su autor", async () => {
    vi.mocked(addClarificationAction).mockResolvedValue({ status: "success" });
    renderEntry({
      clarifications: [
        {
          id: "00000000-0000-4000-8000-000000000002",
          text: "Se avisó a la familia.",
          timeLabel: "24/11/2026 13:00",
          timeIso: "2026-11-24T16:00:00.000Z",
          authorLabel: "Bruno Prueba",
          signature: "Psicología",
        },
      ],
    });

    expect(
      screen.getByText(/^Nota aclaratoria/).closest("p"),
    ).toHaveTextContent(
      "Nota aclaratoria · 24/11/2026 13:00 · Bruno Prueba · Psicología",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Agregar nota aclaratoria" }),
    );
    expect(screen.getByText(/^Se firma como/)).toHaveTextContent(
      "Se firma como Enfermería.",
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Nota aclaratoria" }),
      {
        target: { value: "La familia ya fue avisada." },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar nota" }));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Nota aclaratoria agregada.");
    });
  });

  it("RF-REU-06: anular abre el diálogo con la fecha de la reunión", () => {
    renderEntry();

    fireEvent.click(screen.getByRole("button", { name: "Anular" }));

    expect(
      screen.getByRole("dialog", {
        name: "Anular la reunión del 20/11/2026",
      }),
    ).toHaveTextContent("Sale del historial");
  });
});
