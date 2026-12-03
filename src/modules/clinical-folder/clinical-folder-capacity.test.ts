// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import { signInAsSuperUser } from "@/testing/action-session";

import { buildFictitiousPdf, buildFictitiousPng } from "./annex-test-files";
import { handleClinicalFolderPdfRequest } from "./pdf-route";
import {
  insertFictitiousAttachment,
  insertFictitiousGuestId,
  insertFictitiousPhysicalEvaluationId,
  storeFictitiousFile,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

// CS-06: la carpeta más grande que se puede cargar.
const EVOLUTION_COUNT = 365;
const EVOLUTION_TEXT_LENGTH = 2000;
const MEDICAL_ORDER_COUNT = 365;
const MEDICAL_ORDER_TEXT_LENGTH = 4000;
const PDF_COUNT = 10;
const PDF_PAGE_COUNT = 4;
// Cuatro hojas de este tamaño dejan el PDF justo debajo de su máximo de 16 MB.
const PDF_EXTRA_CONTENT_BYTES_PER_PAGE = 4_190_000;
const IMAGE_COUNT = 10;
// Una imagen cuadrada de este lado queda justo debajo de su máximo de 8 MB.
const IMAGE_SIDE_PIXELS = 1670;
// SC-10: toda respuesta termina antes de 125 segundos.
const RESPONSE_LIMIT_MILLISECONDS = 125_000;
const TEST_TIMEOUT_MILLISECONDS = 600_000;
const MEMORY_SAMPLE_MILLISECONDS = 50;
const BYTES_PER_MEGABYTE = 1024 * 1024;
const PDF_CONTENT_TYPE = "application/pdf";
const PNG_CONTENT_TYPE = "image/png";

async function insertFictitiousEvolutions(guestId: string): Promise<void> {
  await getDatabase().execute(
    sql`insert into daily_evolutions (
          guest_id, signature, text, created_at, editable_until, updated_at
        )
        select
          ${guestId}, 'Medicina',
          left(repeat('Texto ficticio de una evolución diaria. ', 60), ${EVOLUTION_TEXT_LENGTH}),
          now() - make_interval(days => day), now() - make_interval(days => day),
          now() - make_interval(days => day)
        from generate_series(1, ${EVOLUTION_COUNT}) as day`,
  );
}

async function insertFictitiousMedicalOrders(guestId: string): Promise<void> {
  await getDatabase().execute(
    sql`insert into medical_orders (
          guest_id, signature, signer_name, signer_license_number, text,
          created_at, editable_until, updated_at
        )
        select
          ${guestId}, 'Medicina', 'Ana Prueba', 'MN 12345',
          left(repeat('Indicación médica ficticia para la prueba de capacidad. ', 80), ${MEDICAL_ORDER_TEXT_LENGTH}),
          now() - make_interval(days => day), now() - make_interval(days => day),
          now() - make_interval(days => day)
        from generate_series(1, ${MEDICAL_ORDER_COUNT}) as day`,
  );
}

async function attachStoredCopies(
  evaluationId: string,
  file: { bytes: Uint8Array; contentType: string; extension: string },
  count: number,
): Promise<void> {
  for (let position = 1; position <= count; position += 1) {
    await insertFictitiousAttachment({
      target: { physicalEvaluationId: evaluationId },
      fileName: `archivo-ficticio-${position}.${file.extension}`,
      contentType: file.contentType,
      sizeBytes: file.bytes.byteLength,
      objectKey: await storeFictitiousFile(file.bytes, file.contentType),
    });
  }
}

function sampleMemoryPeak(): { startBytes: number; stop: () => number } {
  const startBytes = process.memoryUsage().rss;
  let peakBytes = startBytes;
  const timer = setInterval(() => {
    peakBytes = Math.max(peakBytes, process.memoryUsage().rss);
  }, MEMORY_SAMPLE_MILLISECONDS);
  return {
    startBytes,
    stop: () => {
      clearInterval(timer);
      return Math.max(peakBytes, process.memoryUsage().rss);
    },
  };
}

describe("carpeta completa: capacidad", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it(
    "CS-06, SC-10: genera la carpeta más grande disponible antes de 125 segundos",
    async ({ annotate }) => {
      await signInAsSuperUser();
      const guestId = await insertFictitiousGuestId();
      const evaluationId = await insertFictitiousPhysicalEvaluationId(guestId);
      await insertFictitiousEvolutions(guestId);
      await insertFictitiousMedicalOrders(guestId);
      const pdf = await buildFictitiousPdf({
        pageCount: PDF_PAGE_COUNT,
        extraContentBytesPerPage: PDF_EXTRA_CONTENT_BYTES_PER_PAGE,
      });
      const image = buildFictitiousPng(IMAGE_SIDE_PIXELS, IMAGE_SIDE_PIXELS);
      await attachStoredCopies(
        evaluationId,
        { bytes: pdf, contentType: PDF_CONTENT_TYPE, extension: "pdf" },
        PDF_COUNT,
      );
      await attachStoredCopies(
        evaluationId,
        { bytes: image, contentType: PNG_CONTENT_TYPE, extension: "png" },
        IMAGE_COUNT,
      );
      const memory = sampleMemoryPeak();
      const startedAt = performance.now();

      const response = await handleClinicalFolderPdfRequest(
        new Request(`http://localhost/huespedes/${guestId}/carpeta`),
        guestId,
      );
      const body = await response.arrayBuffer();
      const elapsedMilliseconds = performance.now() - startedAt;
      const peakMegabytes = memory.stop() / BYTES_PER_MEGABYTE;
      const startMegabytes = memory.startBytes / BYTES_PER_MEGABYTE;

      await annotate(
        `PDF de ${(pdf.byteLength / BYTES_PER_MEGABYTE).toFixed(1)} MB, imagen de ${(image.byteLength / BYTES_PER_MEGABYTE).toFixed(1)} MB; carpeta de ${Math.round(body.byteLength / BYTES_PER_MEGABYTE)} MB en ${Math.round(elapsedMilliseconds / 1000)} s; memoria del proceso: ${Math.round(startMegabytes)} MB al empezar y ${Math.round(peakMegabytes)} MB de pico`,
      );
      expect(response.status).toBe(200);
      expect(elapsedMilliseconds).toBeLessThan(RESPONSE_LIMIT_MILLISECONDS);
    },
    TEST_TIMEOUT_MILLISECONDS,
  );
});
