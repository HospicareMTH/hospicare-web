import { describe, expect, it } from "vitest";

import { ALL_PERMISSIONS } from "../permissions";
import {
  listModulePermissions,
  PERMISSION_MODULES,
  type PermissionModule,
} from "./permission-modules";
import { searchPermissionModules } from "./permission-search";

function listFoundLabels(query: string): string[] {
  return searchPermissionModules(PERMISSION_MODULES, query).flatMap((module) =>
    module.sections.flatMap((section) =>
      section.permissions.map(
        (permission) => `${module.label}: ${permission.label}`,
      ),
    ),
  );
}

function findModule(key: string): PermissionModule | undefined {
  return PERMISSION_MODULES.find((module) => module.key === key);
}

describe("RF-ROL-06: módulos de la ventana de permisos", () => {
  it("RF-ROL-06: cada permiso del catálogo está en un solo módulo", () => {
    const listed = PERMISSION_MODULES.flatMap(listModulePermissions);

    expect(listed).toHaveLength(ALL_PERMISSIONS.length);
    expect(new Set(listed)).toEqual(new Set(ALL_PERMISSIONS));
  });

  it("RF-ROL-06: los módulos siguen el orden del menú y después el de Administración", () => {
    expect(PERMISSION_MODULES.map((module) => module.label)).toEqual([
      "Admisiones",
      "Huéspedes",
      "Epicrisis",
      "Reportes del inicio",
      "Documentación",
      "Roles",
      "Usuarios",
      "Invitaciones",
      "Catálogos clínicos",
      "Configuración",
      "Registro de actividad",
    ]);
  });

  it("RNF-27: solo Admisiones, Huéspedes y Epicrisis llevan su color", () => {
    expect(
      PERMISSION_MODULES.flatMap((module) =>
        module.color ? [[module.key, module.color]] : [],
      ),
    ).toEqual([
      ["admissions", "green"],
      ["guests", "ochre"],
      ["epicrises", "plum"],
    ]);
  });

  it("RF-ROL-06: Huéspedes y Catálogos clínicos se ordenan con subtítulos", () => {
    expect(
      findModule("guests")?.sections.map((section) => section.title),
    ).toEqual([
      "Registros",
      "Evaluación CAM",
      "Evaluación física de ingreso",
      "Adjuntos de la evaluación física",
      "Evolución diaria",
      "Indicaciones",
      "Carpeta",
    ]);
    expect(findModule("catalogs")?.sections).toHaveLength(10);
  });
});

describe("RF-ROL-06: buscador de permisos", () => {
  it("RF-ROL-06: no distingue tildes ni mayúsculas y acepta partes de palabras", () => {
    expect(listFoundLabels("EVOLUCION")).toContain(
      "Huéspedes: Anular evoluciones",
    );
    expect(listFoundLabels("epicri")).toContain("Epicrisis: Emitir epicrisis");
  });

  it("RF-ROL-06: acepta las palabras en cualquier orden y exige todas", () => {
    expect(listFoundLabels("evoluciones anular")).toEqual([
      "Huéspedes: Anular evoluciones",
    ]);
  });

  it("RF-ROL-06: encuentra por palabras clave aunque no estén en el nombre", () => {
    expect(listFoundLabels("receta")).toEqual([
      "Huéspedes: Ver indicaciones",
      "Huéspedes: Crear indicaciones",
      "Huéspedes: Modificar indicaciones",
      "Huéspedes: Anular indicaciones",
    ]);
    expect(listFoundLabels("excel epicrisis")).toEqual([
      "Epicrisis: Exportar epicrisis",
    ]);
    expect(listFoundLabels("auditoria")).toContain(
      "Registro de actividad: Ver",
    );
  });

  it("RF-ROL-06: tolera una letra mal escrita en palabras de cinco letras o más", () => {
    expect(listFoundLabels("indicasiones")).toContain(
      "Huéspedes: Ver indicaciones",
    );
    expect(listFoundLabels("evlucion")).toContain(
      "Huéspedes: Ver evoluciones",
    );
    expect(listFoundLabels("xyz")).toEqual([]);
  });

  it("RF-ROL-06: sin texto no muestra resultados", () => {
    expect(searchPermissionModules(PERMISSION_MODULES, "   ")).toEqual([]);
  });
});
