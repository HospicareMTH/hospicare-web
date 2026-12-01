import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { LoadingStatus } from "@/components/shared/loading-status";
import { EPICRISES_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/modules/access";

import { buildEpicrisisPath } from "../schemas";
import { findEpicrisisToEdit } from "../service";
import { EpicrisisForm } from "./epicrisis-form";

const EDIT_TITLE = "Editar epicrisis";

async function EditEpicrisisContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { access } = await requirePermission("epicrises.records.update");
  const { id } = await params;
  const start = await findEpicrisisToEdit(access, id);
  if (!start) {
    notFound();
  }
  if (start.status === "locked") {
    return (
      <SectionSheet destination={EPICRISES_DESTINATION} title={EDIT_TITLE}>
        <Alert>
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
          <AlertDescription className="text-base">
            {start.message}
          </AlertDescription>
        </Alert>
        <div>
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <Link href={buildEpicrisisPath(start.epicrisisId)}>
              Ver la epicrisis
            </Link>
          </Button>
        </div>
      </SectionSheet>
    );
  }

  return (
    <SectionSheet
      destination={EPICRISES_DESTINATION}
      title={`${EDIT_TITLE}: ${start.form.guest.fullName}`}
    >
      <EpicrisisForm mode={{ kind: "edit", form: start.form }} />
    </SectionSheet>
  );
}

export function EditEpicrisisScreen({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <SectionSheet destination={EPICRISES_DESTINATION} title={EDIT_TITLE}>
          <LoadingStatus label="Cargando la epicrisis…" />
        </SectionSheet>
      }
    >
      <EditEpicrisisContent params={params} />
    </Suspense>
  );
}
