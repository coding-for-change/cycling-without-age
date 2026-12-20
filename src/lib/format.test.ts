import {
  formatDayOfMonth,
  formatDistance,
  formatDuration,
  formatHour,
  formatPeriod,
  formatRelativeTime,
  formatShortDateWithWeekday,
  formatTime,
  formatTimeZone,
  notationLocale,
  formatWeekdayNarrow,
  wordsLocale,
} from "@/lib/format";

describe("formatDistance", () => {
  it("uses miles for en-US and kilometres everywhere else", () => {
    expect(formatDistance(1287, "en-US")).toBe("0.8 mi");
    expect(formatDistance(1287, "de-DE")).toBe("1,3 km");
    expect(formatDistance(1287, "da-DK")).toBe("1,3 km");
    expect(formatDistance(1287, "en-GB")).toBe("1.3 km");
  });

  it("drops to metres under a kilometre", () => {
    expect(formatDistance(450, "en-GB")).toBe("450 m");
    expect(formatDistance(454, "en-GB")).toBe("450 m");
    expect(formatDistance(40, "de-DE")).toBe("40 m");
  });

  it("drops the decimal once the number is large", () => {
    expect(formatDistance(12_400, "en-GB")).toBe("12 km");
    expect(formatDistance(612_000, "de-DE")).toBe("612 km");
  });

  it("separates decimals the way each locale does", () => {
    expect(formatDistance(5500, "de-DE")).toBe("5,5 km");
    expect(formatDistance(5500, "en-GB")).toBe("5.5 km");
  });

  it("handles zero", () => {
    expect(formatDistance(0, "en-GB")).toBe("0 m");
  });
});

describe("formatDuration", () => {
  it("reads as minutes below an hour, localised", () => {
    expect(formatDuration(8 * 60, "en-GB")).toBe("8 mins");
    expect(formatDuration(8 * 60, "en-US")).toBe("8 min");
    expect(formatDuration(8 * 60, "de-DE")).toBe("8 Min.");
    expect(formatDuration(8 * 60, "da-DK")).toBe("8 min.");
  });

  it("rounds up, because an underestimate is the worse error", () => {
    expect(formatDuration(61, "en-GB")).toBe("2 mins");
    expect(formatDuration(1, "en-GB")).toBe("1 min");
    expect(formatDuration(0, "en-GB")).toBe("1 min");
  });

  it("splits into hours and minutes past the hour", () => {
    expect(formatDuration(80 * 60, "en-GB")).toBe("1 hr 20 mins");
    expect(formatDuration(120 * 60, "en-GB")).toBe("2 hrs");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-09-05T12:00:00Z");

  it("picks the largest whole unit and speaks the locale", () => {
    const fourDays = new Date("2026-09-01T12:00:00Z");
    expect(formatRelativeTime(fourDays, "en-US", now)).toBe("4d ago");
    expect(formatRelativeTime(fourDays, "de-DE", now)).toBe("vor 4 Tagen");
    expect(
      formatRelativeTime(new Date("2026-09-05T11:30:00Z"), "en-US", now),
    ).toBe("30m ago");
  });

  it("says now inside a minute", () => {
    expect(
      formatRelativeTime(new Date("2026-09-05T11:59:50Z"), "en-US", now),
    ).toBe("now");
  });
});

describe("wordsLocale", () => {
  it("follows the UI language, whatever the browser's notation", () => {
    expect(wordsLocale("de")).toBe("de-DE");
    expect(wordsLocale("da")).toBe("da-DK");
    expect(wordsLocale("sv")).toBe("sv-SE");
    expect(wordsLocale("nl")).toBe("nl-NL");
    expect(wordsLocale("hr")).toBe("hr-HR");
    expect(wordsLocale("en").startsWith("en")).toBe(true);
  });
});

describe("formatWeekdayNarrow", () => {
  it("is a single letter in every supported locale", () => {
    expect(formatWeekdayNarrow("2026-09-14", "en-US")).toBe("M");
    expect(formatWeekdayNarrow("2026-09-14", "de-DE")).toBe("M");
    expect(formatWeekdayNarrow("2026-09-14", "da-DK")).toBe("M");
    expect(formatWeekdayNarrow("2026-09-16", "en-GB")).toBe("W");
  });
});

describe("formatDayOfMonth", () => {
  it("keeps each locale's own notation", () => {
    expect(formatDayOfMonth("2026-09-07", "en-US")).toBe("7");
    expect(formatDayOfMonth("2026-09-07", "de-DE")).toBe("7");
    expect(formatDayOfMonth("2026-09-07", "da-DK")).toBe("7.");
  });
});

describe("formatPeriod", () => {
  it("drops the year from the start only when both ends share it", () => {
    expect(formatPeriod("2026-03-07", "2026-04-05", "en-US")).toEqual({
      from: "Mar 7",
      to: "Apr 5, 2026",
    });
    expect(formatPeriod("2025-12-29", "2026-01-04", "en-US")).toEqual({
      from: "Dec 29, 2025",
      to: "Jan 4, 2026",
    });
  });
});

describe("formatHour", () => {
  const instant = new Date("2026-09-14T08:00:00Z");

  it("lets the locale choose between 12h and 24h", () => {
    expect(formatHour(instant, "en-US", "Europe/Berlin")).toMatch(/^10\sAM$/);
    expect(formatHour(instant, "de-DE", "Europe/Berlin")).toMatch(/^10\sUhr$/);
    expect(formatHour(instant, "en-GB", "Europe/Berlin")).toBe("10");
    expect(formatHour(instant, "da-DK", "Europe/Berlin")).toBe("10");
  });

  it("reads the hour in the given zone, not in UTC", () => {
    expect(formatHour(instant, "en-GB", "UTC")).toBe("08");
    expect(formatHour(instant, "en-GB", "America/Denver")).toBe("02");
  });
});

describe("notationLocale", () => {
  it("follows the language of the page, not the browser", () => {
    expect(notationLocale("da", "en-US,en;q=0.9")).toBe("da-DK");
    expect(notationLocale("de", "en-US")).toBe("de-DE");
  });

  it("lets the browser choose between variants of that language", () => {
    expect(notationLocale("en", "da-DK,en-US;q=0.8")).toBe("en-US");
    expect(notationLocale("en", "en-GB,en;q=0.9")).toBe("en-GB");
  });

  it("writes English the European way unless the reader is American", () => {
    expect(notationLocale("en", "de-DE,de;q=0.9")).toBe("en-GB");
    expect(notationLocale("en", null)).toBe("en-GB");
  });

  it("gives a Danish page Danish dates, times and metres", () => {
    const locale = notationLocale("da", "en-US");
    expect(formatShortDateWithWeekday("2026-11-25", locale)).toBe("ons. 25.11");
    expect(
      formatTime("2026-11-25T10:45:00Z", locale, "Europe/Copenhagen"),
    ).toBe("11.45");
    expect(formatDistance(640, locale)).toBe("640 m");
  });
});

describe("formatTimeZone", () => {
  it("names the zone in the reader's language", () => {
    expect(formatTimeZone("Europe/Copenhagen", "da-DK")).toBe(
      "Centraleuropæisk tid",
    );
    expect(formatTimeZone("Europe/Copenhagen", "en-GB")).toBe(
      "Central European Time",
    );
  });
});
