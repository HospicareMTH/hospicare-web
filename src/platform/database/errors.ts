const UNIQUE_VIOLATION_CODE = "23505";
// Código propio de drizzle/0031: el registro pertenece a un huésped con epicrisis activa.
const CLOSED_RECORD_CODE = "HC005";

function hasDatabaseErrorCode(error: unknown, code: string): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const { cause } = error;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    cause.code === code
  );
}

export function isUniqueViolation(error: unknown): boolean {
  return hasDatabaseErrorCode(error, UNIQUE_VIOLATION_CODE);
}

export function isClosedRecordViolation(error: unknown): boolean {
  return hasDatabaseErrorCode(error, CLOSED_RECORD_CODE);
}
