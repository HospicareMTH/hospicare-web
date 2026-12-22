import { startRegistration } from "@simplewebauthn/browser";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { authClient } from "../../auth/auth-client";
import { PasskeysPanel } from "./passkeys-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@simplewebauthn/browser", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@simplewebauthn/browser")>()),
  browserSupportsWebAuthn: () => true,
  startRegistration: vi.fn(),
}));
vi.mock("../../auth/auth-client", () => ({ authClient: { $fetch: vi.fn() } }));

const DEVICE = { id: "d1", name: "Mi celular", addedOn: "22/12/2026" };

function submitNewDevice() {
  render(<PasskeysPanel isEmailVerified devices={[]} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Agregar este dispositivo" }),
  );
  fireEvent.change(screen.getByLabelText(/Nombre del dispositivo/), {
    target: { value: "Mi celular" },
  });
  fireEvent.change(screen.getByLabelText(/Tu contraseña/), {
    target: { value: "clave-de-prueba-larga" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
}

describe("PasskeysPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-ACC-10: sin correo verificado muestra los dispositivos sin acciones", () => {
    render(<PasskeysPanel isEmailVerified={false} devices={[DEVICE]} />);

    expect(screen.getByText("Mi celular")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("RF-ACC-19: con la contraseña equivocada no llega a pedir la huella", async () => {
    vi.mocked(authClient.$fetch).mockResolvedValue({
      data: null,
      error: { status: 400, code: "INVALID_PASSWORD" },
    } as never);

    submitNewDevice();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("La contraseña no es correcta."),
    );
    expect(startRegistration).not.toHaveBeenCalled();
  });

  it("RF-ACC-19: si se cancela en el dispositivo, avisa y no guarda nada", async () => {
    vi.mocked(authClient.$fetch).mockResolvedValue({
      data: {},
      error: null,
    } as never);
    vi.mocked(startRegistration).mockRejectedValue(new Error("cancelado"));

    submitNewDevice();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringMatching(/no agregamos el dispositivo/),
      ),
    );
    expect(authClient.$fetch).not.toHaveBeenCalledWith(
      "/passkey/verify-registration",
      expect.anything(),
    );
  });
});
