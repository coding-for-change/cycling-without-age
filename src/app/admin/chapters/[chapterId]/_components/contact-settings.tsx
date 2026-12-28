"use client";

import { TriangleAlert } from "lucide-react";
import { InlineField, type InlineFieldLabels } from "@/components/inline-field";
import { FieldRow } from "@/components/settings-rows";
import { CHAPTER_PHONE_MAX } from "@/features/chapters/schemas";
import { updateChapterSettingsAction } from "../actions";

export type ContactSettingsLabels = {
  label: string;
  hint?: string;
  placeholder: string;
  missing: string;
  invalid: string;
  field: InlineFieldLabels;
};

export function ContactSettings({
  chapterId,
  phone,
  fallbackPhone,
  labels,
}: {
  chapterId: string;
  phone: string | null;
  fallbackPhone: string | null;
  labels: ContactSettingsLabels;
}) {
  const inUse = phone ?? fallbackPhone;

  return (
    <div className="grid gap-3">
      {inUse ? null : (
        <p
          role="status"
          className="flex items-start gap-2 rounded-md bg-canvas-deep px-2.5 py-1.5 text-2sm text-ink"
        >
          <TriangleAlert
            aria-hidden
            className="mt-0.5 size-3.5 shrink-0 text-ink-soft"
          />
          {labels.missing}
        </p>
      )}
      <ul className="grid divide-y divide-line">
        <FieldRow
          label={labels.label}
          hint={labels.hint}
        >
          <InlineField
            boxed
            className="mt-1"
            type="tel"
            inputMode="tel"
            maxLength={CHAPTER_PHONE_MAX}
            required={phone === null}
            value={inUse}
            label={labels.label}
            placeholder={labels.placeholder}
            onSave={(next) =>
              updateChapterSettingsAction(chapterId, {
                phoneNumber: next === fallbackPhone ? null : next,
              })
            }
            labels={{
              ...labels.field,
              errors: { ...labels.field.errors, invalidPhone: labels.invalid },
            }}
          />
        </FieldRow>
      </ul>
    </div>
  );
}
