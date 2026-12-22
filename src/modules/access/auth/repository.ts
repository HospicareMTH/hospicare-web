import { asc, eq } from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";

import { passkeys, users } from "../tables";

export async function findUserIdByEmail(email: string): Promise<string | null> {
  const [user] = await getDatabase()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  return user?.id ?? null;
}

export type AccessRevocationRecord = {
  accessRevokedAt: Date | null;
  accessRevokedUntil: Date | null;
};

export async function findAccessRevocation(
  userId: string,
): Promise<AccessRevocationRecord | null> {
  const [user] = await getDatabase()
    .select({
      accessRevokedAt: users.accessRevokedAt,
      accessRevokedUntil: users.accessRevokedUntil,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user ?? null;
}

export async function findPasskeyOwnerId(
  credentialId: string,
): Promise<string | null> {
  const [passkey] = await getDatabase()
    .select({ userId: passkeys.userId })
    .from(passkeys)
    .where(eq(passkeys.credentialID, credentialId))
    .limit(1);
  return passkey?.userId ?? null;
}

export type PasskeySummary = { id: string; name: string; createdAt: Date };

export function findUserPasskeys(userId: string): Promise<PasskeySummary[]> {
  return getDatabase()
    .select({
      id: passkeys.id,
      name: passkeys.name,
      createdAt: passkeys.createdAt,
    })
    .from(passkeys)
    .where(eq(passkeys.userId, userId))
    .orderBy(asc(passkeys.createdAt), asc(passkeys.id));
}

export async function deleteUserPasskeys(
  transaction: DatabaseTransaction,
  userId: string,
): Promise<void> {
  await transaction.delete(passkeys).where(eq(passkeys.userId, userId));
}
