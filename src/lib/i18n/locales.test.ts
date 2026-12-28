import { defaultLocale, localeOfCountry } from "./locales";

describe("localeOfCountry", () => {
  it.each([
    ["DK", "da"],
    ["DE", "de"],
    ["AT", "de"],
    ["SE", "sv"],
    ["NL", "nl"],
    ["HR", "hr"],
  ])("speaks the language of %s", (code, locale) => {
    expect(localeOfCountry(code)).toBe(locale);
  });

  it("reads the code in any case", () => {
    expect(localeOfCountry("dk")).toBe("da");
  });

  it("falls back to the default for a country without its own language", () => {
    expect(localeOfCountry("IE")).toBe(defaultLocale);
    expect(localeOfCountry("")).toBe(defaultLocale);
  });
});
