// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import {
  type Permission,
  PERMISSION_GROUPS,
  type UserAccess,
} from "@/modules/access";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import { getGeneralOperationReportFor } from "./service";

const REPORT_PERMISSION: Permission = "dashboard.general_operation.view";

function createAccess(permissions: readonly Permission[]): UserAccess {
  return {
    userId: "usuario-ficticio",
    roleId: null,
    isSuperUser: false,
    permissions: new Set(permissions),
  };
}

async function insertGuestId(clinicalRecordNumber: number): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', 'Persona', 'Ficticia',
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

async function insertAnnulledEvolution(guestId: string): Promise<void> {
  await getDatabase().execute(
    sql`insert into daily_evolutions (
          guest_id, signature, text, created_at, editable_until, updated_at,
          annulled_at, annulment_reason
        ) values (
          ${guestId}, 'Medicina', 'Texto ficticio de una evolución.', now(),
          now(), now(), now(), 'Cargada en el huésped equivocado'
        )`,
  );
}

async function insertAnnulledMedicalOrderWithClarification(
  guestId: string,
): Promise<void> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into medical_orders (
          guest_id, signature, signer_name, text, created_at, editable_until,
          updated_at, annulled_at, annulment_reason
        ) values (
          ${guestId}, 'Medicina', 'Ana Prueba', 'Texto ficticio de una indicación.',
          now(), now(), now(), now(), 'Cargada en el huésped equivocado'
        )
        returning id`,
  );
  const [medicalOrder] = result.rows;
  if (!medicalOrder) {
    throw new Error("No se creó la indicación de prueba.");
  }
  await getDatabase().execute(
    sql`insert into medical_order_clarifications (
          medical_order_id, signature, text, created_at
        ) values (
          ${medicalOrder.id}, 'Enfermería', 'Nota aclaratoria ficticia.', now()
        )`,
  );
}

async function insertAnnulledTeamMeetingWithClarification(
  guestId: string,
): Promise<void> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into team_meetings (
          guest_id, signature, meeting_date, text, created_at, editable_until,
          updated_at, annulled_at, annulment_reason
        ) values (
          ${guestId}, 'Medicina', '2026-11-10', 'Resumen ficticio de una reunión.',
          now(), now(), now(), now(), 'Cargada en el huésped equivocado'
        )
        returning id`,
  );
  const [teamMeeting] = result.rows;
  if (!teamMeeting) {
    throw new Error("No se creó la reunión de prueba.");
  }
  await getDatabase().execute(
    sql`insert into team_meeting_clarifications (
          team_meeting_id, signature, text, created_at
        ) values (
          ${teamMeeting.id}, 'Enfermería', 'Nota aclaratoria ficticia.', now()
        )`,
  );
}

async function insertOldCreation(): Promise<void> {
  await getDatabase().execute(
    sql`insert into audit_log (action, operation, resource, status, occurred_at)
        values ('guest.created_manually', 'create', 'guest', 'success',
                now() - interval '8 days')`,
  );
}

describe("inicio: reporte Operación general", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-DAS-01, CA-20: sin su permiso no devuelve el reporte", async () => {
    const accessWithoutReport = createAccess(
      PERMISSION_GROUPS.flatMap((group) =>
        group.permissions.map((permission) => permission.key),
      ).filter((permission) => permission !== REPORT_PERMISSION),
    );

    await expect(
      getGeneralOperationReportFor(accessWithoutReport),
    ).resolves.toBeNull();
  });

  it("RF-DAS-02, 7.2: cuenta los huéspedes en internación, las entrevistas pendientes y la carga de 7 días, también la anulada", async () => {
    const guestInCareId = await insertGuestId(1);
    await closeGuestWithEpicrisis(await insertGuestId(2));
    await insertAnnulledEvolution(guestInCareId);
    await insertAnnulledMedicalOrderWithClarification(guestInCareId);
    await insertAnnulledTeamMeetingWithClarification(guestInCareId);
    await insertOldCreation();

    await expect(
      getGeneralOperationReportFor(createAccess([REPORT_PERMISSION])),
    ).resolves.toEqual({
      windowDays: 7,
      guestsInCareCount: 1,
      pendingDecisionCount: 0,
      clinicalRecordsCreatedInWindowCount: 8,
    });
  });
});
