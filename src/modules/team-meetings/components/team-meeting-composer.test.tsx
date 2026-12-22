import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { registerTeamMeetingAction } from "../actions";
import { TeamMeetingComposer } from "./team-meeting-composer";

vi.mock("../actions", () => ({ registerTeamMeetingAction: vi.fn() }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const GUEST_ID = "00000000-0000-4000-8000-000000000001";
const DATE_ERROR = "La fecha de la reunión no puede ser posterior a hoy.";
const TEXT_ERROR = "El resumen debe tener al menos 10 caracteres.";

function renderComposer() {
  render(
    <TeamMeetingComposer
      guestId={GUEST_ID}
      signature="Enfermería"
      today="2026-11-24"
    />,
  );
}

function dateField() {
  return screen.getByRole("textbox", { name: "Fecha de la reunión" });
}

function textField() {
  return screen.getByRole("textbox", { name: "Resumen de la reunión" });
}

function fillAndRegister(date: string, text: string) {
  fireEvent.change(dateField(), { target: { value: date } });
  fireEvent.change(textField(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar reunión" }));
}

describe("TeamMeetingComposer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-REU-03: muestra la firma antes de guardar", () => {
    renderComposer();

    expect(screen.getByText(/^Se firma como/)).toHaveTextContent(
      "Se firma como Enfermería.",
    );
  });

  it("RF-REU-07: si la fecha y el texto son rechazados, conserva lo escrito y avisa junto a cada campo", async () => {
    vi.mocked(registerTeamMeetingAction).mockResolvedValue({
      status: "invalid",
      fieldErrors: { meetingDate: [DATE_ERROR], text: [TEXT_ERROR] },
    });
    renderComposer();

    fillAndRegister("25/11/2026", "Corta");

    expect(await screen.findByText(DATE_ERROR)).toBeInTheDocument();
    expect(screen.getByText(TEXT_ERROR)).toBeInTheDocument();
    expect(dateField()).toHaveValue("25/11/2026");
    expect(dateField()).toBeInvalid();
    expect(textField()).toHaveValue("Corta");
  });

  it("RF-REU-02: al registrar envía la fecha y el texto, informa y deja los campos vacíos", async () => {
    vi.mocked(registerTeamMeetingAction).mockResolvedValue({
      status: "success",
    });
    renderComposer();

    fillAndRegister("20/11/2026", "Se acordó reforzar el acompañamiento.");

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Reunión registrada.");
    });
    expect(registerTeamMeetingAction).toHaveBeenCalledWith(GUEST_ID, {
      meetingDate: "2026-11-20",
      text: "Se acordó reforzar el acompañamiento.",
    });
    expect(dateField()).toHaveValue("");
    expect(textField()).toHaveValue("");
  });
});
