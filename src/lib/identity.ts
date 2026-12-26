import { z } from "zod";
import {
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import type { Locale } from "@/lib/format";

export type Channel = "email" | "phone";

export type Identity =
  { channel: "email"; value: string } | { channel: "phone"; value: string };

export type IdentityProblem = "empty" | "invalidEmail" | "invalidPhone";

export type IdentityResult =
  { ok: true; identity: Identity } | { ok: false; problem: IdentityProblem };

const email = z.email();

export function looksLikePhone(input: string): boolean {
  const trimmed = input.trim();
  if (trimmed.includes("@")) return false;
  return /^[+\d]/.test(trimmed);
}

export function parsePhone(input: string, country?: string): string | null {
  const phone = parsePhoneNumberFromString(
    input.trim(),
    country && isSupportedCountry(country) ? country : undefined,
  );
  return phone?.isValid() ? phone.number : null;
}

export const formatPhone = (phone: string) =>
  parsePhoneNumberFromString(phone)?.formatInternational() ?? phone;

export function parseIdentity(
  input: string,
  country: CountryCode,
): IdentityResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, problem: "empty" };

  if (!looksLikePhone(trimmed)) {
    const parsed = email.safeParse(trimmed.toLowerCase());
    return parsed.success
      ? { ok: true, identity: { channel: "email", value: parsed.data } }
      : { ok: false, problem: "invalidEmail" };
  }

  const phone = parsePhone(trimmed, country);
  return phone
    ? { ok: true, identity: { channel: "phone", value: phone } }
    : { ok: false, problem: "invalidPhone" };
}

const PHONE_EMAIL_DOMAIN = "@phone.cwa.local";

export const phoneTempEmail = (phone: string) =>
  `${phone.replace(/\D/g, "")}${PHONE_EMAIL_DOMAIN}`;

export const isPhoneTempEmail = (address: string) =>
  address.endsWith(PHONE_EMAIL_DOMAIN);

export const COUNTRIES = getCountries();

export const dialCodeOf = (country: CountryCode) =>
  `+${getCountryCallingCode(country)}`;

export function defaultCountryFor(locale: Locale): CountryCode {
  const region = locale.split("-")[1];
  return region && isSupportedCountry(region) ? region : "GB";
}

export type { CountryCode };
