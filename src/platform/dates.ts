export const BUSINESS_TIME_ZONE = "America/Argentina/Buenos_Aires";

const dateFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: BUSINESS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: BUSINESS_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

export function formatIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

export function formatDateTime(date: Date): string {
  return `${formatDate(date)} ${timeFormatter.format(date)}`;
}

const businessDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getBusinessDate(instant: Date): string {
  return businessDateFormatter.format(instant);
}

const businessClockFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function readClockPart(
  parts: readonly Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): number {
  return Number(parts.find((part) => part.type === type)?.value);
}

// RN-01: devuelve la fecha y hora de Buenos Aires expresadas como UTC, para formatos sin zona horaria.
export function toBusinessClock(instant: Date): Date {
  const parts = businessClockFormatter.formatToParts(instant);
  return new Date(
    Date.UTC(
      readClockPart(parts, "year"),
      readClockPart(parts, "month") - 1,
      readClockPart(parts, "day"),
      readClockPart(parts, "hour"),
      readClockPart(parts, "minute"),
      readClockPart(parts, "second"),
    ),
  );
}

export function isAfterBusinessToday(
  isoDate: string,
  now: Date = new Date(),
): boolean {
  return isoDate > getBusinessDate(now);
}

const SEPARATED_DISPLAY_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
const COMPACT_DISPLAY_DATE = /^(\d{2})(\d{2})(\d{4})$/;

function isCalendarDate(isoDate: string): boolean {
  const instant = new Date(`${isoDate}T00:00:00Z`);
  return (
    !Number.isNaN(instant.getTime()) &&
    instant.toISOString().startsWith(isoDate)
  );
}

export function parseDisplayDate(text: string): string | null {
  const trimmedText = text.trim();
  const match =
    SEPARATED_DISPLAY_DATE.exec(trimmedText) ??
    COMPACT_DISPLAY_DATE.exec(trimmedText);
  const [, day, month, year] = match ?? [];
  if (!day || !month || !year) {
    return null;
  }
  const isoDate = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isCalendarDate(isoDate) ? isoDate : null;
}

export const REPORT_WINDOW_DAYS = 7;

const MILLISECONDS_PER_DAY = 86_400_000;

function parseIsoDateParts(isoDate: string): [number, number, number] {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error(`La fecha ${isoDate} no tiene el formato AAAA-MM-DD.`);
  }
  return [year, month, day];
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = parseIsoDateParts(isoDate);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

// RN-01: el instante en que empieza ese día en Buenos Aires.
export function getBusinessDayStart(isoDate: string): Date {
  const [year, month, day] = parseIsoDateParts(isoDate);
  const utcMidnight = Date.UTC(year, month - 1, day);
  const offset = toBusinessClock(new Date(utcMidnight)).getTime() - utcMidnight;
  return new Date(utcMidnight - offset);
}

// 7.2: hoy y los 6 días anteriores en Buenos Aires, del más antiguo a hoy.
export function listReportWindowDates(now: Date): string[] {
  const today = getBusinessDate(now);
  return Array.from({ length: REPORT_WINDOW_DAYS }, (_, position) =>
    addDaysToIsoDate(today, position - REPORT_WINDOW_DAYS + 1),
  );
}

const weekdayFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC",
  weekday: "short",
});

// 7.2: el día de un gráfico, como «lun 30/11».
export function formatIsoWeekdayAndDay(isoDate: string): string {
  const [year, month, day] = parseIsoDateParts(isoDate);
  const weekday = weekdayFormatter
    .format(new Date(Date.UTC(year, month - 1, day)))
    .replace(".", "");
  return `${weekday} ${formatIsoDate(isoDate).slice(0, 5)}`;
}

export type DailyCount = { date: string; count: number };

// 7.2: un valor por cada día de la ventana, con cero en los días sin registros.
export function spreadOverReportWindow(
  now: Date,
  counts: readonly DailyCount[],
): DailyCount[] {
  const countByDate = new Map(counts.map(({ date, count }) => [date, count]));
  return listReportWindowDates(now).map((date) => ({
    date,
    count: countByDate.get(date) ?? 0,
  }));
}

export function getReportWindowStart(now: Date): Date {
  const [firstDate] = listReportWindowDates(now);
  if (!firstDate) {
    throw new Error("La ventana de los reportes no tiene días.");
  }
  return getBusinessDayStart(firstDate);
}

// Años cumplidos a una fecha, con la misma regla que age() de PostgreSQL.
export function computeAgeOn(birthIsoDate: string, onIsoDate: string): number {
  const [birthYear, birthMonth, birthDay] = parseIsoDateParts(birthIsoDate);
  const [year, month, day] = parseIsoDateParts(onIsoDate);
  const hasHadBirthday =
    month > birthMonth || (month === birthMonth && day >= birthDay);
  return year - birthYear - (hasHadBirthday ? 0 : 1);
}

export function countDaysBetween(
  startIsoDate: string,
  endIsoDate: string,
): number {
  const [startYear, startMonth, startDay] = parseIsoDateParts(startIsoDate);
  const [endYear, endMonth, endDay] = parseIsoDateParts(endIsoDate);
  return Math.round(
    (Date.UTC(endYear, endMonth - 1, endDay) -
      Date.UTC(startYear, startMonth - 1, startDay)) /
      MILLISECONDS_PER_DAY,
  );
}
