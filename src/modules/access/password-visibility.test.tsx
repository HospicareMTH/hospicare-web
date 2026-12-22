import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AccountPasswordPanel } from "./account/components/account-password-panel";
import { TwoFactorPanel } from "./account/components/two-factor-panel";
import { NewPasswordFields } from "./auth/components/new-password-fields";
import { SignInForm } from "./auth/components/sign-in-form";
import { CreateUserDialog } from "./users/components/create-user-dialog";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./account/actions", () => ({ createTotpQrCodeAction: vi.fn() }));
vi.mock("./users/actions", () => ({ createUserAction: vi.fn() }));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal("ResizeObserver", ResizeObserverStub);

function expectVisibilityButtons(count: number) {
  expect(
    screen.getAllByRole("button", { name: "Mostrar contraseña" }),
  ).toHaveLength(count);
}

describe("RF-UX-07: todo campo de contraseña se puede ver", () => {
  it("en el inicio de sesión", () => {
    render(<SignInForm labelledBy="titulo" />);

    expectVisibilityButtons(1);
  });

  it("en la contraseña nueva de la invitación y la recuperación", () => {
    render(<NewPasswordFields fieldErrors={{}} />);

    expectVisibilityButtons(2);
  });

  it("en el cambio de contraseña", () => {
    render(<AccountPasswordPanel isEmailVerified />);

    expectVisibilityButtons(3);
  });

  it("en la confirmación del segundo factor", () => {
    render(<TwoFactorPanel isEmailVerified isTwoFactorEnabled={false} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Activar segundo factor" }),
    );

    expectVisibilityButtons(1);
  });

  it("en la contraseña inicial de un usuario", () => {
    render(<CreateUserDialog roles={[]} onClose={vi.fn()} />);

    expectVisibilityButtons(2);
  });
});
