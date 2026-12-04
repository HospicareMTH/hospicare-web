"use server";

import { forbidden } from "next/navigation";

import { hasPermission, requirePermission } from "@/modules/access";
import {
  findGuestPrint,
  type FolderPrintOptionsResult,
  GUEST_REJECTION_MESSAGES,
} from "@/modules/guests";
import { reject } from "@/platform/operation-result";

import { listFolderPrintOptions } from "./service";

// RF-DOC-02: elegir qué sumar a la carpeta pide los mismos permisos que imprimirla.
export async function loadFolderPrintOptionsAction(
  guestId: string,
): Promise<FolderPrintOptionsResult> {
  const { access } = await requirePermission("guests.folders.print");
  if (!hasPermission(access, "guests.records.view")) {
    forbidden();
  }
  const guest = await findGuestPrint(guestId);
  if (!guest) {
    return reject(GUEST_REJECTION_MESSAGES.notFound);
  }
  return { status: "success", options: await listFolderPrintOptions(guest) };
}
