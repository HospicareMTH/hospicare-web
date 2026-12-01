import Link from "next/link";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { EPICRISES_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { Button } from "@/components/ui/button";

import { EPICRISES_PATH } from "../schemas";

export function EpicrisisNotFound() {
  return (
    <SectionSheet
      destination={EPICRISES_DESTINATION}
      title="No encontramos esta epicrisis"
    >
      <p className="text-base text-muted-foreground">
        Puede que la dirección esté incompleta. Buscala desde el listado de
        Epicrisis.
      </p>
      <div>
        <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
          <Link href={EPICRISES_PATH}>Ir a Epicrisis</Link>
        </Button>
      </div>
    </SectionSheet>
  );
}
