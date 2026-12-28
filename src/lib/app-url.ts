import { LOCALE_PARAM } from "@/lib/i18n/locales";

export const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.BETTER_AUTH_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

export const joinUrl = (slug: string) => `${APP_URL}/join/${slug}`;

export const bookingAnswerUrl = (
  token: string,
  answer: "accepted" | "declined",
  locale: string,
) => `${APP_URL}/booking/${token}?answer=${answer}&${LOCALE_PARAM}=${locale}`;

export const calendarFeedUrl = (token: string) =>
  `${APP_URL}/api/calendar/${token}.ics`;

export const APP_STORE_URL =
  process.env.NEXT_PUBLIC_APP_STORE_URL ?? "https://apps.apple.com/";
export const PLAY_STORE_URL =
  process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? "https://play.google.com/store";
