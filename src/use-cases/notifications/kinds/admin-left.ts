import { z } from "zod";
import { chapters } from "@/features/chapters";
import { ORG_NAME } from "@/lib/brand";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import type { EmailStrings } from "@/emails/strings";
import {
  chapterAdminIds,
  countryAdminIds,
  nameOfChapter,
  nameOfCountry,
  superadminIds,
} from "./lookups";
import { defineKind, type DeliveryPolicy, type Message } from "./types";

const POLICY: DeliveryPolicy = { push: true, email: "always", optional: false };

const payload = z.object({ placeName: z.string().nullable() });

const messageFrom =
  (copyKey: "chapterWithoutAdmin" | "countryWithoutAdmin") =>
  (
    { placeName }: z.infer<typeof payload>,
    strings: EmailStrings,
    locale: Locale,
  ): Message => {
    const copy = strings[copyKey];
    const values = { place: placeName ?? ORG_NAME };
    return {
      subject: formatMessage(copy.subject, values, locale),
      preview: copy.preview,
      heading: formatMessage(copy.heading, values, locale),
      body: formatMessage(copy.intro, values, locale),
      cta: copy.cta,
      footer: copy.footer,
      template: copyKey,
    };
  };

export const chapterWithoutAdmin = defineKind({
  event: "chapter.adminLeft",
  category: "membership",
  policy: POLICY,
  payload,
  recipients: async ({ chapterId }) => {
    if ((await chapterAdminIds(chapterId)).length > 0) return [];
    const countryId = await chapters.getChapterCountryId(chapterId);
    const [countryAdmins, superadmins] = await Promise.all([
      countryId ? countryAdminIds(countryId) : [],
      superadminIds(),
    ]);
    return [...countryAdmins, ...superadmins];
  },
  params: async ({ chapterId }) => ({
    placeName: await nameOfChapter(chapterId),
  }),
  href: ({ chapterId }) => `/admin/chapters/${chapterId}`,
  message: messageFrom("chapterWithoutAdmin"),
});

export const countryWithoutAdmin = defineKind({
  event: "country.adminLeft",
  category: "membership",
  policy: POLICY,
  payload,
  recipients: async ({ countryId }) =>
    (await countryAdminIds(countryId)).length > 0 ? [] : superadminIds(),
  params: async ({ countryId }) => ({
    placeName: await nameOfCountry(countryId),
  }),
  href: () => "/admin/countries",
  message: messageFrom("countryWithoutAdmin"),
});
