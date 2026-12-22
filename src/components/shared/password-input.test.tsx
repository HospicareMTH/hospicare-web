import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PasswordInput } from "./password-input";

function renderPasswordInput() {
  render(
    <>
      <label htmlFor="clave">Contraseña</label>
      <PasswordInput
        id="clave"
        name="password"
        autoComplete="current-password"
        required
      />
    </>,
  );
  return screen.getByLabelText("Contraseña");
}

describe("PasswordInput", () => {
  it("RF-UX-07: empieza oculta", () => {
    expect(renderPasswordInput()).toHaveAttribute("type", "password");
  });

  it("RF-UX-07: muestra y vuelve a ocultar lo escrito sin perderlo", () => {
    const input = renderPasswordInput();
    fireEvent.change(input, { target: { value: "clave de prueba" } });

    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));

    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("clave de prueba");

    fireEvent.click(screen.getByRole("button", { name: "Ocultar contraseña" }));

    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveValue("clave de prueba");
  });

  it("RF-UX-07: el botón no envía el formulario", () => {
    const submit = vi.fn();
    render(
      <form onSubmit={submit}>
        <PasswordInput id="clave" />
      </form>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));

    expect(submit).not.toHaveBeenCalled();
  });

  it("RF-UX-07: a la vista, la contraseña no pasa por el corrector ortográfico", () => {
    expect(renderPasswordInput()).toHaveAttribute("spellcheck", "false");
  });

  it("RF-UX-02: conserva los atributos del campo", () => {
    const input = renderPasswordInput();

    expect(input).toBeRequired();
    expect(input).toHaveAttribute("name", "password");
    expect(input).toHaveAttribute("autocomplete", "current-password");
  });
});
