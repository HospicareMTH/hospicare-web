import { z } from "zod";

import { HOME_BLOCKS, WEEKLY_ACTIVITY_VIEWS } from "./tables";

const INVALID_PREFERENCE_MESSAGE = "La vista del inicio no es válida.";

export const homeViewPreferenceSchema = z.object({
  hiddenBlocks: z
    .array(z.enum(HOME_BLOCKS, { error: INVALID_PREFERENCE_MESSAGE }))
    .max(HOME_BLOCKS.length, { error: INVALID_PREFERENCE_MESSAGE })
    .transform((blocks) => [...new Set(blocks)]),
  weeklyActivityView: z.enum(WEEKLY_ACTIVITY_VIEWS, {
    error: INVALID_PREFERENCE_MESSAGE,
  }),
});

export type HomeViewPreference = z.output<typeof homeViewPreferenceSchema>;
