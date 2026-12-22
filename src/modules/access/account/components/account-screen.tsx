import { Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import { ACCOUNT_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { Separator } from "@/components/ui/separator";

import { formatDate } from "@/platform/dates";

import { listUserPasskeys } from "../../auth/service";
import { requireSession } from "../../auth/session";
import { AccountNamePanel } from "./account-name-panel";
import { AccountPasswordPanel } from "./account-password-panel";
import { EmailVerificationPanel } from "./email-verification-panel";
import { PasskeysPanel } from "./passkeys-panel";
import { SignOutButton } from "./sign-out-button";
import { TwoFactorPanel } from "./two-factor-panel";

function AccountSection({
  title,
  titleId,
  children,
}: {
  title: string;
  titleId: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

async function AccountContent() {
  const { user } = await requireSession();
  const isTwoFactorEnabled = user.twoFactorEnabled === true;
  const devices = (await listUserPasskeys(user.id)).map((device) => ({
    id: device.id,
    name: device.name,
    addedOn: formatDate(device.createdAt),
  }));

  return (
    <div className="flex flex-col gap-8">
      <AccountSection title="Perfil" titleId="account-profile-title">
        <AccountNamePanel
          name={user.name}
          isEmailVerified={user.emailVerified}
        />
      </AccountSection>
      <Separator />
      <AccountSection title="Correo" titleId="account-email-title">
        <EmailVerificationPanel
          email={user.email}
          isEmailVerified={user.emailVerified}
        />
      </AccountSection>
      <Separator />
      <AccountSection title="Contraseña" titleId="account-password-title">
        <AccountPasswordPanel isEmailVerified={user.emailVerified} />
      </AccountSection>
      <Separator />
      <AccountSection title="Segundo factor" titleId="account-two-factor-title">
        <TwoFactorPanel
          isEmailVerified={user.emailVerified}
          isTwoFactorEnabled={isTwoFactorEnabled}
        />
      </AccountSection>
      <Separator />
      <AccountSection title="Huella o rostro" titleId="account-passkeys-title">
        <PasskeysPanel isEmailVerified={user.emailVerified} devices={devices} />
      </AccountSection>
      <Separator />
      <AccountSection title="Sesión" titleId="account-session-title">
        <p className="text-base text-muted-foreground">
          Cierra la sesión solo en este dispositivo.
        </p>
        <SignOutButton />
      </AccountSection>
    </div>
  );
}

export function AccountScreen() {
  return (
    <SectionSheet destination={ACCOUNT_DESTINATION}>
      <Suspense fallback={<LoadingStatus label="Cargando tu cuenta…" />}>
        <AccountContent />
      </Suspense>
    </SectionSheet>
  );
}
