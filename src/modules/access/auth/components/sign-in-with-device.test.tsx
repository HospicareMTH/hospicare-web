import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { authClient } from "../auth-client";
import { SignInForm } from "./sign-in-form";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: vi.fn(() => true),
}));
vi.mock("../auth-client", () => ({
  authClient: { signIn: { email: vi.fn(), passkey: vi.fn() } },
}));

function signInWithDevice() {
  render(<SignInForm labelledBy="titulo" />);
  fireEvent.click(
    screen.getByRole("button", { name: "Entrar con huella o rostro" }),
  );
}

describe("SignInForm con huella o rostro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    window.history.replaceState(null, "", "/iniciar-sesion");
  });

  it("RF-ACC-20: entra a la pantalla pedida", async () => {
    window.history.replaceState(null, "", "/?redirectTo=%2Fusuario");
    vi.mocked(authClient.signIn.passkey).mockResolvedValue({
      data: null,
      error: null,
    } as never);

    signInWithDevice();

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/usuario"),
    );
  });

  it.each([
    ["AUTH_CANCELLED", 400, /No se confirmó tu huella o tu rostro/],
    ["PASSKEY_NOT_FOUND", 401, /Este dispositivo no está registrado/],
    ["ACCESS_REVOKED", 403, /Tu acceso está suspendido/],
    [undefined, 429, /Hiciste demasiados intentos/],
  ])("RF-ACC-20, RF-UX-01: avisa ante %s", async (code, status, message) => {
    vi.mocked(authClient.signIn.passkey).mockResolvedValue({
      data: null,
      error: { code, status },
    } as never);

    signInWithDevice();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(message)),
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("RF-ACC-20: avisa si el navegador no lo permite", () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(false);

    signInWithDevice();

    expect(toast.error).toHaveBeenCalledWith(
      "Este navegador no permite entrar con huella o rostro. Entrá con tu contraseña.",
    );
    expect(authClient.signIn.passkey).not.toHaveBeenCalled();
  });
});
