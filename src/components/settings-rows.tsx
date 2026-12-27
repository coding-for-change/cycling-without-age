"use client";

import { useId, type ReactNode } from "react";
import { Switch } from "@/components/ui/switch";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { ActionResult } from "@/components/action-feedback";
import type { InlineFieldLabels } from "@/components/inline-field";
import { useOptimisticSave } from "@/components/use-optimistic-save";
import { cn } from "@/lib/utils";

export function ToggleRow({
  value,
  label,
  hint,
  labels,
  onSave,
}: {
  value: boolean;
  label: string;
  hint: string;
  labels: InlineFieldLabels;
  onSave: (next: boolean) => Promise<ActionResult>;
}) {
  const id = useId();
  const { shown, persist } = useOptimisticSave(
    value,
    (next) => onSave(next),
    labels,
  );

  return (
    <li className="flex min-h-11 items-start justify-between gap-5 py-3">
      <div className="grid gap-1">
        <span
          id={id}
          className="text-sm font-medium"
        >
          {label}
        </span>
        <span className="text-2sm text-ink-soft">{hint}</span>
      </div>
      <Switch
        aria-labelledby={id}
        checked={shown}
        onCheckedChange={(next) => void persist(next, !next)}
        className="mt-1"
      />
    </li>
  );
}

export function SelectRow({
  value,
  label,
  hint,
  placeholder,
  options,
  labels,
  onSave,
  selectClassName,
}: {
  value: string | null;
  label: string;
  hint?: string;
  placeholder?: string;
  options: readonly { value: string; label: string }[];
  labels: InlineFieldLabels;
  onSave: (next: string | null) => Promise<ActionResult>;
  selectClassName?: string;
}) {
  const id = useId();
  const { shown, persist } = useOptimisticSave(
    value,
    (next) => onSave(next),
    labels,
  );

  return (
    <li
      className={cn(
        "flex min-h-11 justify-between gap-5 py-3",
        hint ? "items-start" : "items-center",
      )}
    >
      <div className="grid gap-1">
        <label
          htmlFor={id}
          className="text-sm font-medium"
        >
          {label}
        </label>
        {hint ? <span className="text-2sm text-ink-soft">{hint}</span> : null}
      </div>
      <div className={cn("shrink-0", hint && "mt-1")}>
        <NativeSelect
          id={id}
          wrapperClassName={selectClassName}
          value={shown ?? ""}
          onChange={(event) => {
            const next = event.target.value === "" ? null : event.target.value;
            if (next === shown) return;
            void persist(next, shown);
          }}
        >
          {placeholder ? (
            <NativeSelectOption value="">{placeholder}</NativeSelectOption>
          ) : null}
          {options.map((option) => (
            <NativeSelectOption
              key={option.value}
              value={option.value}
            >
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
    </li>
  );
}

export function FieldRow({
  label,
  hint,
  inline = false,
  children,
}: {
  label: string;
  hint?: string;
  inline?: boolean;
  children: ReactNode;
}) {
  if (inline)
    return (
      <li className="flex min-h-11 min-w-0 items-center justify-between gap-3">
        <span className="shrink-0 text-sm font-medium">{label}</span>
        <div className="flex min-w-0 flex-1 justify-end">{children}</div>
      </li>
    );

  return (
    <li className="grid gap-1 py-3">
      <span className="text-sm font-medium">{label}</span>
      {hint ? <span className="text-2sm text-ink-soft">{hint}</span> : null}
      {children}
    </li>
  );
}
