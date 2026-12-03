import { describeRecordAuthor } from "@/components/shared/record-author";
import {
  getCurrentUser,
  hasPermission,
  type UserAccess,
} from "@/modules/access";
import { resolveProfessionalSignature } from "@/modules/catalogs";
import { buildGuestPath, type GuestTabSlot } from "@/modules/guests";
import {
  getMedicalOrderTemplate,
  isWithinEditWindow,
} from "@/modules/settings";
import { formatDateTime } from "@/platform/dates";

import { listMedicalOrders, type MedicalOrderView } from "../service";
import { MedicalOrderComposer } from "./medical-order-composer";
import {
  MedicalOrderEntry,
  type MedicalOrderEntryData,
} from "./medical-order-entry";

function canChangeGuestRecords(guest: GuestTabSlot): boolean {
  return !guest.isAnnulled && !guest.isClosed;
}

// RF-IND-08: la ruta del PDF incluye al huésped para no servir una indicación ajena.
function buildMedicalOrderPdfPath(guestId: string, medicalOrderId: string) {
  return `${buildGuestPath(guestId)}/indicaciones/${medicalOrderId}/pdf`;
}

function toEntryData(
  medicalOrder: MedicalOrderView,
  access: UserAccess,
  guest: GuestTabSlot,
  clarificationSignature: string | null,
  now: Date,
): MedicalOrderEntryData {
  const isWithinWindow = isWithinEditWindow(medicalOrder.editableUntil, now);
  const isAuthor = medicalOrder.authorUserId === access.userId;
  const canChange = canChangeGuestRecords(guest) && isAuthor && isWithinWindow;
  const wasModified =
    medicalOrder.updatedAt.getTime() !== medicalOrder.registeredAt.getTime();
  return {
    id: medicalOrder.id,
    version: medicalOrder.version,
    text: medicalOrder.text,
    timeLabel: formatDateTime(medicalOrder.registeredAt),
    timeIso: medicalOrder.registeredAt.toISOString(),
    authorLabel: describeRecordAuthor(medicalOrder.authorName),
    signature: medicalOrder.signature,
    // RF-IND-04: con epicrisis activa queda bloqueada aunque siga dentro de la ventana.
    isLocked: guest.isClosed || !isWithinWindow,
    pdfHref: buildMedicalOrderPdfPath(guest.id, medicalOrder.id),
    editableUntilLabel: canChange
      ? formatDateTime(medicalOrder.editableUntil)
      : null,
    modifiedAtLabel: wasModified
      ? formatDateTime(medicalOrder.updatedAt)
      : null,
    clarifications: medicalOrder.clarifications.map((clarification) => ({
      id: clarification.id,
      text: clarification.text,
      timeLabel: formatDateTime(clarification.createdAt),
      timeIso: clarification.createdAt.toISOString(),
      authorLabel: describeRecordAuthor(clarification.authorName),
      signature: clarification.signature,
    })),
    canEdit: canChange && hasPermission(access, "guests.medical_orders.update"),
    canAnnul: canChange && hasPermission(access, "guests.medical_orders.annul"),
    clarificationSignature,
  };
}

async function findComposerData(userId: string) {
  const [signature, template] = await Promise.all([
    resolveProfessionalSignature(userId),
    getMedicalOrderTemplate(),
  ]);
  return { signature, template };
}

export async function GuestMedicalOrders({ guest }: { guest: GuestTabSlot }) {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, "guests.medical_orders.view")) {
    return null;
  }
  const canWrite =
    canChangeGuestRecords(guest) &&
    hasPermission(access, "guests.medical_orders.create");
  const [medicalOrders, composerData] = await Promise.all([
    listMedicalOrders(guest.id),
    canWrite ? findComposerData(access.userId) : null,
  ]);
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      {composerData !== null && (
        <div className="flex flex-col border-b pb-6">
          <MedicalOrderComposer
            guestId={guest.id}
            signature={composerData.signature}
            template={composerData.template}
          />
        </div>
      )}
      {medicalOrders.length > 0 ? (
        <ol className="flex flex-col">
          {medicalOrders.map((medicalOrder) => (
            <MedicalOrderEntry
              key={`${medicalOrder.id}-${medicalOrder.version}-${medicalOrder.clarifications.length}`}
              medicalOrder={toEntryData(
                medicalOrder,
                access,
                guest,
                composerData?.signature ?? null,
                now,
              )}
            />
          ))}
        </ol>
      ) : (
        <p className="text-base text-muted-foreground">
          Todavía no hay indicaciones registradas.
        </p>
      )}
    </div>
  );
}
