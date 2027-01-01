import { z } from "zod";
import { RIDER_NOTE_MAX } from "@/features/passengers/schemas";
import { gender } from "@/features/profile/schemas";
import { parseIdentity, type CountryCode } from "@/lib/identity";

export const GENDERS = gender.options;

export type AddPassengerFieldErrors = {
  firstName: string;
  lastName: string;
  birthDate: string;
  birthDateRange: string;
  gender: string;
  contact: string;
  helperName: string;
  helperRelationship: string;
  helperContact: string;
  tooLong: string;
};

export type FormValues = {
  firstName: string;
  lastName: string;
  birthDate: string;
  gender: (typeof GENDERS)[number];
  contact: string;
  withHelper: boolean;
  helperName: string;
  helperRelationship: string;
  helperContact: string;
  needsWheelchairBike: boolean;
  riderNote: string;
};

export const EARLIEST_BIRTHDAY = "1900-01-01";

export const schemaOf = (
  country: CountryCode,
  errors: AddPassengerFieldErrors,
) => {
  const name = (missing: string) =>
    z.string().trim().min(1, missing).max(80, errors.tooLong);
  const text = (max: number) => z.string().trim().max(max, errors.tooLong);
  return z
    .object({
      firstName: name(errors.firstName),
      lastName: name(errors.lastName),
      birthDate: z
        .string()
        .trim()
        .min(1, errors.birthDate)
        .refine(
          (value) =>
            !value ||
            (value >= EARLIEST_BIRTHDAY &&
              new Date(value).getTime() <= Date.now()),
          errors.birthDateRange,
        ),
      gender: z.enum(GENDERS, { error: errors.gender }),
      contact: text(254),
      withHelper: z.boolean(),
      helperName: text(120),
      helperRelationship: text(80),
      helperContact: text(254),
      needsWheelchairBike: z.boolean(),
      riderNote: text(RIDER_NOTE_MAX),
    })
    .superRefine(
      (values, ctx) => {
        const issue = (path: keyof FormValues, message: string) =>
          ctx.addIssue({ code: "custom", message, path: [path] });
        const valid = (value: unknown) =>
          typeof value === "string" && parseIdentity(value, country).ok;
        const filled = (value: unknown) =>
          typeof value === "string" && value.trim().length > 0;

        if (!values.withHelper) {
          if (filled(values.contact) && !valid(values.contact))
            issue("contact", errors.contact);
          return;
        }
        if (!filled(values.helperName)) issue("helperName", errors.helperName);
        if (!filled(values.helperRelationship))
          issue("helperRelationship", errors.helperRelationship);
        if (!valid(values.helperContact))
          issue("helperContact", errors.helperContact);
      },
      { when: () => true },
    );
};

export const FIELD_OF_INPUT = {
  firstName: "firstName",
  lastName: "lastName",
  birthDate: "birthDate",
  gender: "gender",
  contact: "contact",
  "helper.name": "helperName",
  "helper.relationship": "helperRelationship",
  "helper.contact": "helperContact",
  "needs.note": "riderNote",
} as const satisfies Record<string, keyof FormValues>;

export const serverMessage = (
  field: (typeof FIELD_OF_INPUT)[keyof typeof FIELD_OF_INPUT],
  errors: AddPassengerFieldErrors,
) =>
  field === "birthDate"
    ? errors.birthDateRange
    : field === "riderNote"
      ? errors.tooLong
      : errors[field];
