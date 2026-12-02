// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FICTITIOUS_SUPER_USER,
  signInAsSuperUser,
} from "@/testing/action-session";

import {
  addClarification,
  annulDailyEvolution,
  listDailyEvolutionPrints,
  listDailyEvolutions,
  registerDailyEvolution,
} from "./service";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

const FIRST_TEXT = "Ingresó acompañado por su familia, tranquilo.";
const SECOND_TEXT = "Pasó la noche sin dolor.";
const CLARIFICATION_TEXT = "Durmió con la medicación de rescate.";
const ANNULMENT_REASON = "Cargada en el huésped equivocado";
const DATE_TIME_PATTERN = String.raw`\d{2}/\d{2}/\d{4} \d{2}:\d{2}`;

async function insertFictitiousGuestId(): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          1, '2026-11-12', 'Persona', 'Ficticia',
          '1950-01-01', '11222333', 'Calle Ficticia 123', 'manual'
        )
        returning id`,
  );
  const [guest] = result.rows;
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

async function registerEvolutionId(
  actorUserId: string,
  guestId: string,
  text: string,
): Promise<string> {
  await registerDailyEvolution(actorUserId, guestId, text);
  const evolution = (await listDailyEvolutions(guestId)).find(
    (candidate) => candidate.text === text,
  );
  if (!evolution) {
    throw new Error("No se registró la evolución de prueba.");
  }
  return evolution.id;
}

function moveRegistrationOneHourBack(evolutionId: string) {
  return getDatabase().execute(
    sql`update daily_evolutions
        set created_at = created_at - interval '1 hour',
            updated_at = updated_at - interval '1 hour'
        where id = ${evolutionId}`,
  );
}

function annulWithoutKnownActor(evolutionId: string) {
  return getDatabase().execute(
    sql`update daily_evolutions
        set annulled_at = now(), annulment_reason = ${ANNULMENT_REASON}
        where id = ${evolutionId}`,
  );
}

describe("evolución diaria en la carpeta", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-DOC-03, R-12: imprime las anuladas en su lugar, con quién la anuló, cuándo y el motivo, y las notas debajo", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const firstId = await registerEvolutionId(actorUserId, guestId, FIRST_TEXT);
    await moveRegistrationOneHourBack(firstId);
    const secondId = await registerEvolutionId(
      actorUserId,
      guestId,
      SECOND_TEXT,
    );
    await addClarification(actorUserId, secondId, CLARIFICATION_TEXT);
    await annulDailyEvolution(actorUserId, firstId, ANNULMENT_REASON);

    const [first, second, ...rest] = await listDailyEvolutionPrints(guestId);

    expect(rest).toEqual([]);
    expect(first?.text).toBe(FIRST_TEXT);
    expect(first?.heading).toMatch(
      new RegExp(`^${DATE_TIME_PATTERN} · ${FICTITIOUS_SUPER_USER.name} · .+$`),
    );
    expect(first?.annulmentLine).toMatch(
      new RegExp(
        `^Anulada el ${DATE_TIME_PATTERN} por ${FICTITIOUS_SUPER_USER.name}\\. Motivo: ${ANNULMENT_REASON}$`,
      ),
    );
    expect(first?.modifiedLine).toBeNull();
    expect(first?.clarifications).toEqual([]);
    expect(second?.text).toBe(SECOND_TEXT);
    expect(second?.annulmentLine).toBeNull();
    expect(second?.clarifications).toEqual([
      {
        heading: expect.stringMatching(
          new RegExp(
            `^Nota aclaratoria · ${DATE_TIME_PATTERN} · ${FICTITIOUS_SUPER_USER.name} · .+$`,
          ),
        ),
        text: CLARIFICATION_TEXT,
      },
    ]);
  });

  it("R-12: si quien anuló ya no tiene cuenta, lo dice", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const evolutionId = await registerEvolutionId(
      actorUserId,
      guestId,
      FIRST_TEXT,
    );
    await annulWithoutKnownActor(evolutionId);

    const [evolution] = await listDailyEvolutionPrints(guestId);

    expect(evolution?.annulmentLine).toMatch(
      new RegExp(
        `^Anulada el ${DATE_TIME_PATTERN} por una persona que ya no tiene cuenta\\. Motivo: ${ANNULMENT_REASON}$`,
      ),
    );
  });

  it("R-12: si el registro de actividad no tiene la anulación, no inventa un responsable", async () => {
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`insert into daily_evolutions (
            guest_id, signature, text, created_at, editable_until, updated_at,
            annulled_at, annulment_reason
          ) values (
            ${guestId}, 'Medicina', ${FIRST_TEXT}, now(), now(), now(),
            now(), ${ANNULMENT_REASON}
          )`,
    );

    const [evolution] = await listDailyEvolutionPrints(guestId);

    expect(evolution?.annulmentLine).toMatch(
      new RegExp(
        `^Anulada el ${DATE_TIME_PATTERN}\\. Motivo: ${ANNULMENT_REASON}$`,
      ),
    );
  });

  it("RF-DOC-03: una evolución corregida avisa cuándo se modificó", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const evolutionId = await registerEvolutionId(
      actorUserId,
      guestId,
      FIRST_TEXT,
    );
    await moveRegistrationOneHourBack(evolutionId);
    await getDatabase().execute(
      sql`update daily_evolutions set updated_at = now() where id = ${evolutionId}`,
    );

    const [evolution] = await listDailyEvolutionPrints(guestId);

    expect(evolution?.modifiedLine).toMatch(
      new RegExp(`^Modificada el ${DATE_TIME_PATTERN}\\.$`),
    );
  });
});
