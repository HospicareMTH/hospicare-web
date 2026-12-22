import { describe, expect, it } from "vitest";

import {
  type Permission,
  PERMISSION_GROUPS,
  type UserAccess,
} from "@/modules/access";

import { findVisibleManualSection, listVisibleManualSections } from "./service";

function createAccess(permissions: readonly Permission[]): UserAccess {
  return {
    userId: "usuario-ficticio",
    roleId: null,
    isSuperUser: false,
    permissions: new Set(permissions),
  };
}

const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((group) =>
  group.permissions.map((permission) => permission.key),
);

function listSectionIds(permissions: readonly Permission[]): string[] {
  return listVisibleManualSections(createAccess(permissions)).map(
    (section) => section.id,
  );
}

describe("manual funcional", () => {
  it("RF-MAN-01, RF-ROL-03: el rol Usuario ve solo lo que puede usar", () => {
    expect(listSectionIds(["documentation.app.view"])).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
    ]);
  });

  it("RF-MAN-01: con todos los permisos ve todas las secciones, en orden", () => {
    expect(listSectionIds(ALL_PERMISSIONS)).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "reportes",
      "admisiones",
      "huespedes",
      "evaluaciones",
      "evolucion-diaria",
      "indicaciones",
      "reunion-de-equipo",
      "epicrisis",
      "carpeta-del-huesped",
      "usuarios",
      "roles",
      "invitaciones",
      "catalogos",
      "configuracion",
      "registro-de-actividad",
    ]);
  });

  it("muestra cada sección de Administración según su permiso de ver", () => {
    expect(
      listSectionIds(["documentation.app.view", "admin.religion_options.view"]),
    ).toContain("catalogos");
    expect(
      listSectionIds([
        "documentation.app.view",
        "admin.healthcare_professionals.view",
      ]),
    ).toContain("catalogos");
    expect(
      listSectionIds(["documentation.app.view", "admin.invitations.view"]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "invitaciones",
    ]);
  });

  it("RF-MAN-02: Admisiones se ve con permiso de ver entrevistas, y Reportes con cualquiera de sus reportes", () => {
    expect(
      listSectionIds(["documentation.app.view", "admissions.interviews.view"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "admisiones"]);
    expect(
      listSectionIds(["documentation.app.view", "dashboard.admissions.view"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "reportes"]);
  });

  it("RF-MAN-02, RF-LOG-01: el Registro de actividad se ve con su permiso, y Reportes con el reporte Accesos", () => {
    expect(
      listSectionIds(["documentation.app.view", "admin.logs.view"]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "registro-de-actividad",
    ]);
    expect(
      listSectionIds(["documentation.app.view", "dashboard.accesses.view"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "reportes"]);
  });

  it("RF-MAN-02: Internaciones, Evaluaciones, Evolución diaria, Indicaciones, Reunión de equipo y Configuración se ven con su permiso de ver", () => {
    expect(
      listSectionIds(["documentation.app.view", "guests.records.view"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "huespedes"]);
    expect(
      listSectionIds(["documentation.app.view", "guests.cam_evaluations.view"]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "evaluaciones",
    ]);
    expect(
      listSectionIds([
        "documentation.app.view",
        "guests.physical_evaluations.view",
      ]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "evaluaciones",
    ]);
    expect(
      listSectionIds([
        "documentation.app.view",
        "guests.daily_evolutions.view",
      ]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "evolucion-diaria",
    ]);
    expect(
      listSectionIds(["documentation.app.view", "guests.medical_orders.view"]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "indicaciones",
    ]);
    expect(
      listSectionIds(["documentation.app.view", "guests.team_meetings.view"]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "reunion-de-equipo",
    ]);
    expect(
      listSectionIds(["documentation.app.view", "admin.system_settings.view"]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "configuracion",
    ]);
  });

  it("RF-MAN-02, 7.2: Reportes se ve con el reporte Operación general", () => {
    expect(
      listSectionIds([
        "documentation.app.view",
        "dashboard.general_operation.view",
      ]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "reportes"]);
  });

  it("RF-MAN-02: Reportes se ve con el reporte Huéspedes o con Seguimiento clínico", () => {
    expect(
      listSectionIds(["documentation.app.view", "dashboard.guests.view"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "reportes"]);
    expect(
      listSectionIds([
        "documentation.app.view",
        "dashboard.clinical_follow_up.view",
      ]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "reportes"]);
  });

  it("RF-MAN-02, RF-EPI-01: Epicrisis se ve con permiso de ver epicrisis, y Reportes con su reporte", () => {
    expect(
      listSectionIds(["documentation.app.view", "epicrises.records.view"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "epicrisis"]);
    expect(
      listSectionIds(["documentation.app.view", "dashboard.epicrises.view"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio", "reportes"]);
  });

  it("RF-MAN-02: cada sección dice qué hace, quién la usa, cómo se usa y sus reglas", () => {
    const sections = listVisibleManualSections(createAccess(ALL_PERMISSIONS));
    const ids = sections.map((section) => section.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const section of sections) {
      expect(section.summary.length).toBeGreaterThan(0);
      expect(section.audience.length).toBeGreaterThan(0);
      expect(section.topics.length).toBeGreaterThan(0);
      expect(section.rules.length).toBeGreaterThan(0);
    }
  });

  it("RF-MAN-02, RF-DOC-02: Carpeta del huésped se ve con permiso de ver huéspedes y de imprimir carpetas", () => {
    expect(
      listSectionIds([
        "documentation.app.view",
        "guests.records.view",
        "guests.folders.print",
      ]),
    ).toEqual([
      "como-se-usa",
      "ingreso",
      "mi-cuenta",
      "inicio",
      "huespedes",
      "carpeta-del-huesped",
    ]);
    expect(
      listSectionIds(["documentation.app.view", "guests.folders.print"]),
    ).toEqual(["como-se-usa", "ingreso", "mi-cuenta", "inicio"]);
  });

  it("RF-MAN-02, RF-DAS-03: Inicio se ve para todos y explica sus bloques y cómo personalizarlo", () => {
    const section = listVisibleManualSections(
      createAccess(["documentation.app.view"]),
    ).find(({ id }) => id === "inicio");

    expect(section?.topics.map(({ title }) => title)).toEqual([
      "Huéspedes internados",
      "Entrevistas pendientes",
      "Personalizar el inicio",
    ]);
  });

  it("RF-MAN-02, RF-IND-08: Indicaciones explica cómo registrarlas, corregirlas, aclararlas e imprimirlas", () => {
    const section = listVisibleManualSections(
      createAccess(["documentation.app.view", "guests.medical_orders.view"]),
    ).find(({ id }) => id === "indicaciones");

    expect(section?.topics.map(({ title }) => title)).toEqual([
      "Registrar una indicación",
      "La firma",
      "Ver las indicaciones",
      "Corregir o anular una indicación",
      "Agregar una nota aclaratoria",
      "Imprimir una indicación",
    ]);
    expect(section?.states.map(({ name }) => name)).toEqual([
      "Editable",
      "Bloqueada",
      "Anulada",
    ]);
  });

  it("RF-MAN-02, RF-REU-01 a RF-REU-06: Reunión de equipo explica cómo registrarlas, corregirlas y aclararlas", () => {
    const section = listVisibleManualSections(
      createAccess(["documentation.app.view", "guests.team_meetings.view"]),
    ).find(({ id }) => id === "reunion-de-equipo");

    expect(section?.topics.map(({ title }) => title)).toEqual([
      "Registrar una reunión",
      "La firma",
      "Ver las reuniones",
      "Corregir o anular una reunión",
      "Agregar una nota aclaratoria",
    ]);
    expect(section?.states.map(({ name }) => name)).toEqual([
      "Editable",
      "Bloqueada",
      "Anulada",
    ]);
  });

  it("RF-MAN-02, RF-ADJ-01: Admisiones y Evaluaciones explican sus adjuntos", () => {
    const sections = listVisibleManualSections(createAccess(ALL_PERMISSIONS));
    const topicTitles = (sectionId: string) =>
      sections
        .find((section) => section.id === sectionId)
        ?.topics.map((topic) => topic.title);

    expect(topicTitles("admisiones")).toContain("Adjuntos de una entrevista");
    const interviewAttachments = sections
      .find((section) => section.id === "admisiones")
      ?.topics.find((topic) => topic.title === "Adjuntos de una entrevista");
    const interviewAttachmentsText = [
      ...(interviewAttachments?.paragraphs ?? []),
      ...(interviewAttachments?.steps ?? []),
    ].join(" ");
    expect(interviewAttachmentsText).toContain("«Agregar archivos»");
    expect(interviewAttachmentsText).toContain("«Se elimina al guardar»");
    expect(interviewAttachmentsText).not.toContain("«Subir adjuntos»");
    expect(topicTitles("evaluaciones")).toContain(
      "Adjuntos de la evaluación física de ingreso",
    );
    const evaluationAttachments = sections
      .find((section) => section.id === "evaluaciones")
      ?.topics.find(
        (topic) =>
          topic.title === "Adjuntos de la evaluación física de ingreso",
      );
    const evaluationAttachmentsText = [
      ...(evaluationAttachments?.paragraphs ?? []),
      ...(evaluationAttachments?.steps ?? []),
    ].join(" ");
    expect(evaluationAttachmentsText).toContain("«Agregar archivos»");
    expect(evaluationAttachmentsText).toContain("«Se elimina al guardar»");
    expect(evaluationAttachmentsText).not.toContain("pide confirmación");
  });

  it("RF-MAN-02, RF-HUE-04, RF-FIS-02: la ficha y la evaluación física explican la vista en solo lectura", () => {
    const sections = listVisibleManualSections(createAccess(ALL_PERMISSIONS));
    const topicText = (sectionId: string, title: string) => {
      const topic = sections
        .find((section) => section.id === sectionId)
        ?.topics.find((candidate) => candidate.title === title);
      return [...(topic?.paragraphs ?? []), ...(topic?.steps ?? [])].join(" ");
    };

    expect(topicText("huespedes", "Ver la ficha")).toContain("solo lectura");
    expect(topicText("evaluaciones", "Evaluación física de ingreso")).toContain(
      "«Ver la evaluación»",
    );
  });

  it("RF-MAN-02, RF-EPI-05: Ver una epicrisis explica el formulario sin cambios, los días de seguimiento y cómo volver", () => {
    const epicrisesSection = listVisibleManualSections(
      createAccess(ALL_PERMISSIONS),
    ).find((section) => section.id === "epicrisis");
    const viewTopic = epicrisesSection?.topics.find(
      (topic) => topic.title === "Ver una epicrisis",
    );
    const viewText = viewTopic?.paragraphs.join(" ") ?? "";

    expect(viewText).toContain("mismo formulario de la emisión");
    expect(viewText).toContain("días de seguimiento");
    expect(viewText).toContain("«Volver a Epicrisis»");
  });

  it("RF-MAN-02, RF-TAB-02: Cómo se usa explica la exportación a Excel y cada listado la menciona", () => {
    const sections = listVisibleManualSections(createAccess(ALL_PERMISSIONS));
    const sectionText = (sectionId: string) =>
      sections
        .find((section) => section.id === sectionId)
        ?.topics.flatMap((topic) => topic.paragraphs)
        .join(" ") ?? "";

    expect(
      sections
        .find((section) => section.id === "como-se-usa")
        ?.topics.map((topic) => topic.title),
    ).toContain("Exportar un listado a Excel");
    for (const sectionId of [
      "admisiones",
      "huespedes",
      "epicrisis",
      "registro-de-actividad",
    ]) {
      expect(sectionText(sectionId)).toContain("«Exportar a Excel»");
    }
    expect(
      sections.find((section) => section.id === "registro-de-actividad")
        ?.decisions,
    ).toEqual([]);
  });

  it("RF-MAN-01: abre una sección visible por su dirección", () => {
    const lookup = findVisibleManualSection(
      createAccess(["documentation.app.view"]),
      "ingreso",
    );

    expect(lookup.status).toBe("visible");
  });

  it("RF-MAN-01, RF-ROL-08: rechaza una sección sin permiso", () => {
    expect(
      findVisibleManualSection(
        createAccess(["documentation.app.view"]),
        "usuarios",
      ),
    ).toEqual({ status: "forbidden" });
  });

  it("RF-MAN-01: no encuentra una sección que no existe", () => {
    expect(
      findVisibleManualSection(createAccess(ALL_PERMISSIONS), "no-existe"),
    ).toEqual({ status: "missing" });
  });
});
