import type { BetterAuthPlugin } from "better-auth";
import {
  createAuthEndpoint,
  freshSessionMiddleware,
  sensitiveSessionMiddleware,
} from "better-auth/api";
import { z } from "zod";

export const PASSKEY_PASSWORD_CONFIRMATION_PATH = "/passkey/confirm-password";

export const passwordConfirmation = {
  id: "password-confirmation",
  endpoints: {
    confirmPasskeyPassword: createAuthEndpoint(
      PASSKEY_PASSWORD_CONFIRMATION_PATH,
      {
        method: "POST",
        body: z.object({ password: z.string() }),
        use: [sensitiveSessionMiddleware, freshSessionMiddleware],
      },
      async (context) => {
        await context.context.password.checkPassword(
          context.context.session.user.id,
          context,
        );
        return context.json({ status: true });
      },
    ),
  },
} satisfies BetterAuthPlugin;
