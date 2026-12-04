import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { TextField, YesNoField } from "./form-fields";

function YesNoHarness() {
  const [value, setValue] = useState(false);
  return (
    <YesNoField
      id="metastasis"
      label="Metástasis"
      value={value}
      onValueChange={setValue}
    />
  );
}

describe("YesNoField", () => {
  it("RF-ENT-02: arranca en No y marca la respuesta elegida", () => {
    render(<YesNoHarness />);
    const group = screen.getByRole("radiogroup", { name: "Metástasis" });
    const yes = screen.getByRole("radio", { name: "Sí" });
    const no = screen.getByRole("radio", { name: "No" });

    expect(group).toBeInTheDocument();
    expect(no).toHaveAttribute("aria-checked", "true");

    fireEvent.click(yes);

    expect(yes).toHaveAttribute("aria-checked", "true");
    expect(yes).toHaveAttribute("data-state", "on");
    expect(no).toHaveAttribute("aria-checked", "false");
  });

  it("RF-ENT-02: volver a tocar la respuesta elegida no la deja sin responder", () => {
    render(<YesNoHarness />);
    const no = screen.getByRole("radio", { name: "No" });

    fireEvent.click(no);

    expect(no).toHaveAttribute("aria-checked", "true");
  });
});

describe("campos en solo lectura", () => {
  it("RF-ENT-03: Sí/No muestra la respuesta y no la deja cambiar", () => {
    const onValueChange = vi.fn();
    render(
      <YesNoField
        id="metastasis"
        label="Metástasis"
        value
        onValueChange={onValueChange}
        isRequired
        isReadOnly
      />,
    );
    const group = screen.getByRole("radiogroup", { name: "Metástasis" });

    fireEvent.click(screen.getByRole("radio", { name: "No" }));

    expect(group).toHaveAttribute("aria-readonly", "true");
    expect(screen.getByRole("radio", { name: "Sí" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.queryByText("*")).not.toBeInTheDocument();
  });

  it("RF-ENT-03: un texto vacío dice Sin cargar y no marca obligatorio", () => {
    render(
      <TextField
        id="direccion"
        label="Dirección"
        value=""
        onValueChange={() => {}}
        maxLength={100}
        isRequired
        isReadOnly
        errors={undefined}
      />,
    );
    const field = screen.getByRole("textbox", { name: "Dirección" });

    expect(field).toHaveAttribute("readonly");
    expect(field).not.toBeRequired();
    expect(field).toHaveAttribute("placeholder", "Sin cargar");
    expect(screen.queryByText("*")).not.toBeInTheDocument();
  });
});
