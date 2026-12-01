import { expect, type Page, test } from "@playwright/test";

import { insertInterview } from "../src/modules/admissions/test-fixtures";
import { attachments } from "../src/modules/attachments/tables";
import { buildFictitiousAttachment } from "../src/modules/attachments/test-fixtures";
import { insertEpicrisis } from "../src/modules/epicrises/test-fixtures";
import { insertGuest } from "../src/modules/guests/test-fixtures";
import { getDatabase } from "../src/platform/database/client";
import { signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.22" } });

const FICTITIOUS_PDF = {
  name: "estudio-ficticio.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.7 estudio ficticio de una prueba"),
};

async function insertInterviewNamed(firstName: string): Promise<string> {
  const [interview] = await insertInterview({
    guestFirstName: firstName,
    guestLastName: "Adjuntos",
  });
  if (!interview) {
    throw new Error("No se creó la entrevista de prueba.");
  }
  return interview.id;
}

async function insertAttachmentRecord(
  interviewId: string,
  fileName: string,
): Promise<void> {
  await getDatabase()
    .insert(attachments)
    .values(
      buildFictitiousAttachment({
        admissionInterviewId: interviewId,
        fileName,
      }),
    );
}

async function openAttachmentsTab(page: Page, label: string) {
  await page.getByRole("tab", { name: label }).click();
  return page.getByRole("tabpanel", { name: label });
}

test("RF-ADJ-01, RF-ADJ-02, RF-ENT-03: sube un PDF a una entrevista y lo muestra en la pestaña Adjuntos", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Elsa");

  await page.goto(`/admisiones/${interviewId}`);
  await signIn(page);
  const attachmentsPanel = await openAttachmentsTab(page, "Adjuntos (0)");
  await expect(
    attachmentsPanel.getByText("Esta entrevista no tiene adjuntos."),
  ).toBeVisible();

  await attachmentsPanel
    .getByRole("button", { name: "Subir adjuntos" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Subir adjuntos" });
  await dialog.getByLabel("Archivos").setInputFiles(FICTITIOUS_PDF);
  await expect(
    dialog
      .getByRole("list", { name: "Archivos elegidos" })
      .getByText("PDF · 1 KB"),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Subir", exact: true }).click();

  await expect(page.getByText("Se subió 1 adjunto.")).toBeVisible();
  const updatedAttachments = await openAttachmentsTab(page, "Adjuntos (1)");
  await expect(
    updatedAttachments.getByText("estudio-ficticio.pdf"),
  ).toBeVisible();
});

test("RF-ADJ-05, SA-03: abre el adjunto en una pestaña nueva con un enlace firmado", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Irma");

  await page.goto(`/admisiones/${interviewId}`);
  await signIn(page);
  const attachmentsPanel = await openAttachmentsTab(page, "Adjuntos (0)");
  await attachmentsPanel
    .getByRole("button", { name: "Subir adjuntos" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Subir adjuntos" });
  await dialog.getByLabel("Archivos").setInputFiles(FICTITIOUS_PDF);
  await dialog.getByRole("button", { name: "Subir", exact: true }).click();
  await expect(page.getByText("Se subió 1 adjunto.")).toBeVisible();
  const updatedAttachments = await openAttachmentsTab(page, "Adjuntos (1)");

  const link = updatedAttachments.getByRole("link", {
    name: "Abrir estudio-ficticio.pdf (se abre en una pestaña nueva)",
  });
  await expect(link).toHaveAttribute("target", "_blank");
  const href = await link.getAttribute("href");
  if (!href) {
    throw new Error("El adjunto no tiene enlace.");
  }

  const redirect = await page.request.get(href, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  const signedUrl = redirect.headers()["location"] ?? "";
  expect(signedUrl).toContain("X-Amz-Signature=");
  expect(signedUrl).toContain("X-Amz-Expires=60");
  const file = await page.request.get(signedUrl);
  expect(file.ok()).toBe(true);
  expect(await file.text()).toBe(FICTITIOUS_PDF.buffer.toString());
});

test("RF-ADJ-01: avisa qué archivo no se puede subir y no deja confirmar", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Nora");

  await page.goto(`/admisiones/${interviewId}`);
  await signIn(page);
  const attachmentsPanel = await openAttachmentsTab(page, "Adjuntos (0)");
  await attachmentsPanel
    .getByRole("button", { name: "Subir adjuntos" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Subir adjuntos" });
  await dialog.getByLabel("Archivos").setInputFiles({
    name: "pagina.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>no permitido</p>"),
  });

  await expect(
    dialog.getByText(
      "No se puede subir este tipo de archivo. Elegí un PDF, una imagen JPG o PNG, o un archivo de Word o Excel.",
    ),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Subir", exact: true }),
  ).toBeDisabled();
});

test("CA-14, RN-05: con epicrisis activa los adjuntos de la entrevista se pueden ver pero no subir ni eliminar", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Olga");
  const [guest] = await insertGuest({
    clinicalRecordNumber: 900_771,
    firstName: "Olga",
    lastName: "Adjuntos",
    dni: "30444171",
    origin: "admission",
    admissionInterviewId: interviewId,
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  await insertEpicrisis(guest.id, {
    guestFirstName: "Olga",
    guestLastName: "Adjuntos",
    guestDni: "30444171",
  });

  await insertAttachmentRecord(interviewId, "informe-previo.pdf");

  await page.goto(`/admisiones/${interviewId}`);
  await signIn(page);
  const attachmentsPanel = await openAttachmentsTab(page, "Adjuntos (1)");

  await expect(attachmentsPanel.getByText("informe-previo.pdf")).toBeVisible();
  await expect(
    attachmentsPanel.getByRole("button", { name: "Subir adjuntos" }),
  ).toHaveCount(0);
  await expect(
    attachmentsPanel.getByRole("button", {
      name: "Eliminar informe-previo.pdf",
    }),
  ).toHaveCount(0);
});

test("RF-ADJ-03: elimina un adjunto de la entrevista después de confirmar", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Delia");
  await insertAttachmentRecord(interviewId, "estudio-repetido.pdf");

  await page.goto(`/admisiones/${interviewId}`);
  await signIn(page);
  const attachmentsPanel = await openAttachmentsTab(page, "Adjuntos (1)");
  await attachmentsPanel
    .getByRole("button", { name: "Eliminar estudio-repetido.pdf" })
    .click();
  const confirmation = page.getByRole("alertdialog", {
    name: "¿Eliminar estudio-repetido.pdf?",
  });
  await confirmation.getByRole("button", { name: "Eliminar adjunto" }).click();

  await expect(
    page.getByText("Se eliminó estudio-repetido.pdf."),
  ).toBeVisible();
  const updatedPanel = await openAttachmentsTab(page, "Adjuntos (0)");
  await expect(
    updatedPanel.getByText("Esta entrevista no tiene adjuntos."),
  ).toBeVisible();
});
