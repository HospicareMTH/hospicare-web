import { describe, expect, it } from "vitest";

import {
  computeAgeOn,
  countDaysBetween,
  formatDate,
  formatDateTime,
  formatIsoDate,
  formatIsoWeekdayAndDay,
  getBusinessDate,
  isAfterBusinessToday,
  parseDisplayDate,
  addDaysToIsoDate,
  getBusinessDayStart,
  getReportWindowStart,
  listReportWindowDates,
} from "./dates";

describe("parseDisplayDate", () => {
  it("RN-03: lee DD/MM/AAAA, con un dígito o con otros separadores", () => {
    expect(parseDisplayDate("05/03/2026")).toBe("2026-03-05");
    expect(parseDisplayDate(" 5/3/2026 ")).toBe("2026-03-05");
    expect(parseDisplayDate("05-03-2026")).toBe("2026-03-05");
    expect(parseDisplayDate("05032026")).toBe("2026-03-05");
  });

  it.each(["30/02/2026", "2026-03-05", "5/3/26", "", "hoy"])(
    "no acepta %j",
    (text) => {
      expect(parseDisplayDate(text)).toBeNull();
    },
  );
});

describe("getBusinessDate", () => {
  it("RN-01: devuelve AAAA-MM-DD del día en Buenos Aires", () => {
    expect(getBusinessDate(new Date("2026-03-05T02:59:00Z"))).toBe(
      "2026-03-04",
    );
    expect(getBusinessDate(new Date("2026-03-05T03:00:00Z"))).toBe(
      "2026-03-05",
    );
  });
});

describe("isAfterBusinessToday", () => {
  const lateNightInBuenosAires = new Date("2026-11-17T02:30:00Z");

  it("RN-02: hoy en Buenos Aires no es futuro aunque en UTC ya sea mañana", () => {
    expect(isAfterBusinessToday("2026-11-16", lateNightInBuenosAires)).toBe(
      false,
    );
  });

  it("RN-02: mañana en Buenos Aires es futuro", () => {
    expect(isAfterBusinessToday("2026-11-17", lateNightInBuenosAires)).toBe(
      true,
    );
  });
});

describe("formatDate", () => {
  it("RN-01, RN-03: muestra DD/MM/AAAA en hora de Buenos Aires", () => {
    expect(formatDate(new Date("2026-03-05T02:30:00Z"))).toBe("04/03/2026");
    expect(formatDate(new Date("2026-03-05T03:00:00Z"))).toBe("05/03/2026");
  });
});

describe("formatIsoDate", () => {
  it("RN-03: muestra una fecha de calendario como DD/MM/AAAA sin correrla de día", () => {
    expect(formatIsoDate("2026-03-05")).toBe("05/03/2026");
  });
});

describe("formatDateTime", () => {
  it("RN-01: muestra DD/MM/AAAA HH:mm en hora de Buenos Aires", () => {
    expect(formatDateTime(new Date("2026-11-10T23:05:00Z"))).toBe(
      "10/11/2026 20:05",
    );
    expect(formatDateTime(new Date("2026-11-11T03:00:00Z"))).toBe(
      "11/11/2026 00:00",
    );
  });
});

describe("computeAgeOn", () => {
  it("RF-EPI-04: cuenta los años cumplidos a la fecha de fin", () => {
    expect(computeAgeOn("1950-01-01", "2026-11-20")).toBe(76);
    expect(computeAgeOn("1950-11-21", "2026-11-20")).toBe(75);
    expect(computeAgeOn("1950-11-20", "2026-11-20")).toBe(76);
  });

  it("RF-EPI-04: quien nació un 29 de febrero cumple al llegar marzo en años no bisiestos", () => {
    expect(computeAgeOn("2000-02-29", "2027-02-28")).toBe(26);
    expect(computeAgeOn("2000-02-29", "2027-03-01")).toBe(27);
  });
});

describe("countDaysBetween", () => {
  it("RF-EPI-05: el mismo día cuenta 0 y el cambio de hora no corre la cuenta", () => {
    expect(countDaysBetween("2026-11-20", "2026-11-20")).toBe(0);
    expect(countDaysBetween("2026-11-12", "2026-11-20")).toBe(8);
    expect(countDaysBetween("2026-02-27", "2026-03-02")).toBe(3);
  });
});

describe("ventana de los reportes", () => {
  it("7.2, RN-01: son hoy y los 6 días anteriores en Buenos Aires", () => {
    const lateNightInBuenosAires = new Date("2026-11-25T02:30:00Z");

    expect(listReportWindowDates(lateNightInBuenosAires)).toEqual([
      "2026-11-18",
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
      "2026-11-23",
      "2026-11-24",
    ]);
  });

  it("7.2, RN-01: empieza a la medianoche de Buenos Aires del primer día", () => {
    expect(getReportWindowStart(new Date("2026-11-24T15:00:00Z"))).toEqual(
      new Date("2026-11-18T03:00:00Z"),
    );
  });

  it("RN-01: el día de Buenos Aires empieza a las 03:00 UTC", () => {
    expect(getBusinessDayStart("2026-03-01")).toEqual(
      new Date("2026-03-01T03:00:00Z"),
    );
  });

  it("suma días cruzando el mes y el año", () => {
    expect(addDaysToIsoDate("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysToIsoDate("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("día del gráfico", () => {
  it("7.2: muestra el día de la semana abreviado y la fecha sin año", () => {
    expect(formatIsoWeekdayAndDay("2026-11-30")).toBe("lun 30/11");
    expect(formatIsoWeekdayAndDay("2026-12-06")).toBe("dom 06/12");
  });
});
