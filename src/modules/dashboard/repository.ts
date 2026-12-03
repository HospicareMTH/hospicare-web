import { eq } from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";

import type { HomeViewPreference } from "./schemas";
import { homeViewPreferences } from "./tables";

export async function findHomeViewPreference(
  userId: string,
): Promise<HomeViewPreference | null> {
  const [preference] = await getDatabase()
    .select({
      hiddenBlocks: homeViewPreferences.hiddenBlocks,
      weeklyActivityView: homeViewPreferences.weeklyActivityView,
    })
    .from(homeViewPreferences)
    .where(eq(homeViewPreferences.userId, userId));
  return preference ?? null;
}

export async function upsertHomeViewPreference(
  transaction: DatabaseTransaction,
  userId: string,
  preference: HomeViewPreference,
): Promise<void> {
  await transaction
    .insert(homeViewPreferences)
    .values({ userId, ...preference })
    .onConflictDoUpdate({
      target: homeViewPreferences.userId,
      set: { ...preference, updatedAt: new Date() },
    });
}
