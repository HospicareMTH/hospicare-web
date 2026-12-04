import { expect, type Page, test } from "@playwright/test";

import { insertInterview } from "../src/modules/admissions/test-fixtures";
import { attachments } from "../src/modules/attachments/tables";
import { buildFictitiousAttachment } from "../src/modules/attachments/test-fixtures";
import { insertEpicrisis } from "../src/modules/epicrises/test-fixtures";
import { insertGuest } from "../src/modules/guests/test-fixtures";
import { getDatabase } from "../src/platform/database/client";
import { fillRequiredInterviewFields, signIn } from "./fixtures";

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

const CLOSED_INTERVIEW_MESSAGE =
  "El huésped de esta entrevista tiene una epicrisis activa: la entrevista no se puede modificar.";

async function openAttachmentsTab(page: Page, label: string) {
  await page.getByRole("tab", { name: label }).click();
  return page.getByRole("tabpanel", { name: label });
}

async function chooseFileToUpload(
  page: Page,
  tabLabel: string,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const attachmentsPanel = await openAttachmentsTab(page, tabLabel);
  await attachmentsPanel.getByLabel("Agregar archivos").setInputFiles(file);
  return attachmentsPanel;
}

async function uploadWhileEditing(page: Page, interviewId: string) {
  await chooseFileToUpload(page, "Adjuntos (0)", FICTITIOUS_PDF);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Se subió 1 adjunto.")).toBeVisible();
  await expect(page).toHaveURL(`/admisiones/${interviewId}`);
}

test("RF-ADJ-01, RF-ADJ-02, RF-ENT-03: al crear la entrevista, el PDF elegido se sube después de guardarla y al verla solo se consulta", async ({
  page,
}) => {
  await page.goto("/admisiones/nueva");
  await signIn(page);
  await fillRequiredInterviewFields(page, "Elsa");
  const attachmentsPanel = await chooseFileToUpload(
    page,
    "Adjuntos",
    FICTITIOUS_PDF,
  );
  await expect(
    attachmentsPanel
      .getByRole("list", { name: "Archivos para subir" })
      .getByText("PDF · 1 KB"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Guardar entrevista" }).click();

  await expect(page.getByText("Entrevista guardada.")).toBeVisible();
  await expect(page.getByText("Se subió 1 adjunto.")).toBeVisible();
  await expect(page).toHaveURL(/\/admisiones\/[0-9a-f-]{36}$/);
  const savedAttachments = await openAttachmentsTab(page, "Adjuntos (1)");
  await expect(
    savedAttachments.getByText("estudio-ficticio.pdf"),
  ).toBeVisible();
  await expect(savedAttachments.getByLabel("Agregar archivos")).toHaveCount(0);
  await expect(
    savedAttachments.getByRole("button", { name: /^Eliminar/ }),
  ).toHaveCount(0);
});

test("RF-ADJ-01, RF-ADJ-05, SA-03: al editar se sube el adjunto y se abre en una pestaña nueva con un enlace firmado", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Irma");

  await page.goto(`/admisiones/${interviewId}/editar`);
  await signIn(page);
  await uploadWhileEditing(page, interviewId);
  const savedAttachments = await openAttachmentsTab(page, "Adjuntos (1)");

  const link = savedAttachments.getByRole("link", {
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

test("RF-ADJ-01: un archivo que no se puede subir impide guardar y marca la pestaña Adjuntos", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Nora");

  await page.goto(`/admisiones/${interviewId}/editar`);
  await signIn(page);
  const attachmentsPanel = await chooseFileToUpload(page, "Adjuntos (0)", {
    name: "pagina.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>no permitido</p>"),
  });
  await expect(
    attachmentsPanel.getByText(
      "No se puede subir este tipo de archivo. Elegí un PDF, una imagen JPG o PNG, o un archivo de Word o Excel.",
    ),
  ).toBeVisible();

  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(
    page.getByText("Hay datos para corregir. Revisá las secciones marcadas."),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Adjuntos (0), tiene datos para corregir" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(`/admisiones/${interviewId}/editar`);

  await attachmentsPanel
    .getByRole("button", { name: "Quitar pagina.html" })
    .click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await expect(page).toHaveURL(`/admisiones/${interviewId}`);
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
  await expect(attachmentsPanel.getByLabel("Agregar archivos")).toHaveCount(0);
  await expect(
    attachmentsPanel.getByRole("button", {
      name: "Eliminar informe-previo.pdf",
    }),
  ).toHaveCount(0);

  await page.goto(`/admisiones/${interviewId}/editar`);
  await expect(page.getByText(CLOSED_INTERVIEW_MESSAGE)).toBeVisible();
  await expect(page.getByLabel("Agregar archivos")).toHaveCount(0);
});

test("RF-ADJ-03: al editar, el adjunto marcado se elimina recién al guardar", async ({
  page,
}) => {
  const interviewId = await insertInterviewNamed("Delia");
  await insertAttachmentRecord(interviewId, "estudio-repetido.pdf");

  await page.goto(`/admisiones/${interviewId}/editar`);
  await signIn(page);
  const attachmentsPanel = await openAttachmentsTab(page, "Adjuntos (1)");
  await attachmentsPanel
    .getByRole("button", { name: "Eliminar estudio-repetido.pdf" })
    .click();
  await expect(
    attachmentsPanel.getByText("Se elimina al guardar"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(
    page.getByText("Se eliminó estudio-repetido.pdf."),
  ).toBeVisible();
  await expect(page).toHaveURL(`/admisiones/${interviewId}`);
  const savedAttachments = await openAttachmentsTab(page, "Adjuntos (0)");
  await expect(
    savedAttachments.getByText("Esta entrevista no tiene adjuntos."),
  ).toBeVisible();
});
