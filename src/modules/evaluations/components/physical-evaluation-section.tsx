import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import { getCurrentUser, hasPermission } from "@/modules/access";
import type { GuestTabSlot } from "@/modules/guests";
import { formatIsoDate } from "@/platform/dates";

import { buildPhysicalEvaluationPath } from "../schemas";
import { findPhysicalEvaluationOfGuest } from "../service";
import { EvaluationHistory } from "./evaluation-history";

const SECTION_TITLE_ID = "physical-evaluation-title";

export async function PhysicalEvaluationSection({
  guest,
}: {
  guest: GuestTabSlot;
}) {
  const { access } = await getCurrentUser();
  const evaluation = await findPhysicalEvaluationOfGuest(guest.id);
  const canChange = !guest.isAnnulled && !guest.isClosed;
  const canCreate =
    canChange &&
    !evaluation &&
    hasPermission(access, "guests.physical_evaluations.create");

  return (
    <section aria-labelledby={SECTION_TITLE_ID} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id={SECTION_TITLE_ID} className="text-lg font-semibold">
          Evaluación física de ingreso
        </h2>
        {canCreate && (
          <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
            <Link href={buildPhysicalEvaluationPath(guest.id)}>
              <HugeiconsIcon
                icon={PlusSignIcon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Cargar evaluación física de ingreso
            </Link>
          </Button>
        )}
        {evaluation && (
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <Link href={buildPhysicalEvaluationPath(guest.id)}>
              Ver la evaluación
            </Link>
          </Button>
        )}
      </div>
      {evaluation ? (
        <div className="flex flex-col gap-1">
          <p className="text-base">
            Fecha de la evaluación:{" "}
            <span className="tabular-nums">
              {formatIsoDate(evaluation.input.evaluationDate)}
            </span>
            .
          </p>
          <EvaluationHistory {...evaluation} />
        </div>
      ) : (
        <p className="text-base text-muted-foreground">
          Todavía no se cargó la evaluación física de ingreso.
        </p>
      )}
    </section>
  );
}
