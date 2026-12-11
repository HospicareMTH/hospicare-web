// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createAttachmentDownloadUrl,
  createAttachmentUploadUrl,
  findAttachmentSize,
  findStorageOrigin,
} from "./object-storage";

const PDF_CONTENT_TYPE = "application/pdf";
const FICTITIOUS_CONTENT = new Blob(["%PDF-1.7 documento ficticio"]);
const UPLOAD_EXPIRATION_SECONDS = 600;
const EXPIRED_SIGNATURE_AGE_MILLISECONDS = 11 * 60 * 1000;
const FORBIDDEN_STATUS = 403;
const DOWNLOAD_EXPIRATION_SECONDS = 60;
const EXPIRED_DOWNLOAD_AGE_MILLISECONDS = 2 * 60 * 1000;

function buildObjectKey(): string {
  return `pruebas/${randomUUID()}`;
}

function createUploadUrl(objectKey: string, sizeBytes: number) {
  return createAttachmentUploadUrl({
    objectKey,
    contentType: PDF_CONTENT_TYPE,
    sizeBytes,
    expiresInSeconds: UPLOAD_EXPIRATION_SECONDS,
  });
}

function upload(url: string, body: Blob, contentType = PDF_CONTENT_TYPE) {
  return fetch(url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body,
  });
}

describe("almacenamiento de adjuntos", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("SA-04: sube un archivo con el enlace firmado y consulta su tamaño", async () => {
    const objectKey = buildObjectKey();
    const url = await createUploadUrl(objectKey, FICTITIOUS_CONTENT.size);

    const response = await upload(url, FICTITIOUS_CONTENT);

    expect(response.ok).toBe(true);
    expect(await findAttachmentSize(objectKey)).toBe(FICTITIOUS_CONTENT.size);
  });

  it("SA-04: rechaza un archivo de tamaño distinto del firmado", async () => {
    const objectKey = buildObjectKey();
    const url = await createUploadUrl(objectKey, FICTITIOUS_CONTENT.size + 1);

    const response = await upload(url, FICTITIOUS_CONTENT);

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(await findAttachmentSize(objectKey)).toBeNull();
  });

  it("SA-04: rechaza un archivo de tipo distinto del firmado", async () => {
    const objectKey = buildObjectKey();
    const url = await createUploadUrl(objectKey, FICTITIOUS_CONTENT.size);

    const response = await upload(url, FICTITIOUS_CONTENT, "text/html");

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(await findAttachmentSize(objectKey)).toBeNull();
  });

  it("CS-10: rechaza un enlace de carga vencido", async () => {
    const objectKey = buildObjectKey();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() - EXPIRED_SIGNATURE_AGE_MILLISECONDS);
    const url = await createUploadUrl(objectKey, FICTITIOUS_CONTENT.size);
    vi.useRealTimers();

    const response = await upload(url, FICTITIOUS_CONTENT);

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(await findAttachmentSize(objectKey)).toBeNull();
  });

  it("CS-10, SA-03: el enlace de lectura deja de servir pasados sus 60 segundos", async () => {
    const objectKey = buildObjectKey();
    await upload(
      await createUploadUrl(objectKey, FICTITIOUS_CONTENT.size),
      FICTITIOUS_CONTENT,
    );
    const download = {
      objectKey,
      fileName: "estudio.pdf",
      disposition: "inline" as const,
      expiresInSeconds: DOWNLOAD_EXPIRATION_SECONDS,
    };
    const currentUrl = await createAttachmentDownloadUrl(download);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() - EXPIRED_DOWNLOAD_AGE_MILLISECONDS);
    const expiredUrl = await createAttachmentDownloadUrl(download);
    vi.useRealTimers();

    expect((await fetch(currentUrl)).ok).toBe(true);
    expect((await fetch(expiredUrl)).status).toBe(FORBIDDEN_STATUS);
  });

  it("RF-ADJ-04: informa que no existe un objeto que nunca se subió", async () => {
    expect(await findAttachmentSize(buildObjectKey())).toBeNull();
  });
});

describe("findStorageOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("SP-06: devuelve el origen del almacenamiento configurado, sin la ruta", () => {
    vi.stubEnv(
      "STORAGE_ENDPOINT",
      "https://almacenamiento.ejemplo.test/bucket",
    );

    expect(findStorageOrigin()).toBe("https://almacenamiento.ejemplo.test");
  });

  it("SP-06: no devuelve ningún origen si el almacenamiento no está configurado", () => {
    vi.stubEnv("STORAGE_ENDPOINT", "");

    expect(findStorageOrigin()).toBeUndefined();
  });
});
