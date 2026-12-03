import { type AnyColumn, type SQL, sql } from "drizzle-orm";

import { BUSINESS_TIME_ZONE } from "@/platform/dates";

// RN-01: el día de Buenos Aires de un instante, como AAAA-MM-DD; la zona es una constante, no un dato.
export function toBusinessDateSql(column: AnyColumn): SQL<string> {
  return sql<string>`to_char(${column} at time zone ${sql.raw(`'${BUSINESS_TIME_ZONE}'`)}, 'YYYY-MM-DD')`;
}
