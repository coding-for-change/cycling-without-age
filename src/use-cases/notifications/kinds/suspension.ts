import { z } from "zod";
import { profile } from "@/features/profile";
import { defineKind } from "./types";

/** The account is shut, so mail is the only way left to reach the person. */
const POLICY = { push: false, email: "always", optional: false } as const;

/** The admin's note stays on the account and is read when the mail is written. */
export const accountSuspended = defineKind({
  event: "account.suspended",
  category: "moderation",
  policy: POLICY,
  payload: z.object({
    userId: z.string(),
    note: z.string().nullable().optional(),
  }),
  recipients: async (event) => [event.userId],
  params: async (event) => ({ userId: event.userId }),
  hydrate: async (params) => ({
    ...params,
    note: (await profile.getSuspension(params.userId))?.note ?? null,
  }),
  href: () => "/legal/terms",
  message: ({ note }, strings) => {
    const { intro, ...copy } = strings.accountSuspended;
    return {
      ...copy,
      template: "accountSuspended",
      body: `${intro} ${strings.contentRemoved.objection}`,
      note: note
        ? { heading: strings.contentRemoved.noteHeading, text: note }
        : null,
    };
  },
});

export const accountReinstated = defineKind({
  event: "account.reinstated",
  category: "moderation",
  policy: POLICY,
  payload: z.object({}),
  recipients: async (event) => [event.userId],
  params: async () => ({}),
  href: () => "/sign-in",
  message: (_params, strings) => ({
    ...strings.accountReinstated,
    template: "accountReinstated",
  }),
});
