"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { notify } from "@/components/action-feedback";
import { AppDrawer, submitOnCmdEnter } from "@/components/app-drawer";
import { EntityCombobox } from "@/components/entity-combobox";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { createEmbedAction } from "@/features/embeds/actions";
import {
  EMBED_LAYOUTS,
  EMBED_NAME_MAX,
  type EmbedLayout,
  type EmbedScope,
} from "@/features/embeds/schemas";
import { useDrawerParam } from "@/hooks/use-drawer-param";
import type { Dictionary } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import { haptics } from "@/lib/native/haptics";
import { Segmented } from "../../_components/segmented";
import {
  languageOptions,
  localeOf,
  type LanguageChoice,
} from "./language-options";
import { LayoutSketch } from "./layout-sketch";

export type EmbedOwnerOption = { id: string; name: string };
export type EmbedPreset = { scope: EmbedScope; id: string };

type Props = {
  countries: EmbedOwnerOption[];
  chapters: EmbedOwnerOption[];
  preset: EmbedPreset | null;
  scopeQuery: string;
  language: Locale;
  labels: Dictionary["admin"]["embeds"];
};

export function EmbedCreateDrawer(props: Props) {
  const { creating, close } = useDrawerParam();
  return creating ? (
    <CreateForm
      {...props}
      onClose={close}
    />
  ) : null;
}

const onlyOne = (options: EmbedOwnerOption[]) =>
  options.length === 1 ? options[0].id : null;

function CreateForm({
  countries,
  chapters,
  preset,
  scopeQuery,
  language,
  labels,
  onClose,
}: Props & { onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const nameId = useId();
  const ownerId = useId();
  const languageId = useId();
  const [name, setName] = useState("");
  const [scope, setScope] = useState<EmbedScope>(
    preset?.scope ?? (countries.length > 0 ? "country" : "chapter"),
  );
  const [owners, setOwners] = useState<Record<EmbedScope, string | null>>({
    country: preset?.scope === "country" ? preset.id : onlyOne(countries),
    chapter: preset?.scope === "chapter" ? preset.id : onlyOne(chapters),
  });
  const [locale, setLocale] = useState<LanguageChoice>(language);
  const [layout, setLayout] = useState<EmbedLayout>("list");
  const [pending, startTransition] = useTransition();
  const { create } = labels;
  const owner = owners[scope];

  const refuse = (message: string) => {
    haptics.warning();
    toast.error(message);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const trimmed = name.trim();
    if (!trimmed) return refuse(labels.errors.nameRequired);
    if (!owner) return refuse(labels.errors.ownerRequired);
    startTransition(async () => {
      const settings = { name: trimmed, locale: localeOf(locale), layout };
      const result = await createEmbedAction(
        scope === "country"
          ? { ...settings, scope, countryId: owner }
          : { ...settings, scope, chapterId: owner },
      );
      notify(result, {
        done: formatMessage(create.created, { name: trimmed }, language),
        errors: labels.errors,
      });
      if (result.ok) router.push(`/admin/embeds/${result.id}${scopeQuery}`);
    });
  };

  return (
    <AppDrawer
      open
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
      dismissible={!pending}
      title={create.title}
      description={create.body}
      footer={
        <Button
          type="submit"
          form={formId}
          disabled={pending}
          variant="brand"
          className="min-h-11"
        >
          {create.submit}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        onKeyDown={submitOnCmdEnter}
        aria-busy={pending}
        className="grid gap-5"
      >
        <Field>
          <FieldLabel htmlFor={nameId}>{labels.fields.name}</FieldLabel>
          <Input
            id={nameId}
            value={name}
            maxLength={EMBED_NAME_MAX}
            autoFocus
            autoComplete="off"
            placeholder={create.namePlaceholder}
            onChange={(event) => setName(event.target.value)}
            className="h-11 border-line text-base"
          />
          <FieldDescription>{create.nameHint}</FieldDescription>
        </Field>

        {countries.length > 0 && chapters.length > 0 ? (
          <Field>
            <FieldLabel>{labels.fields.scope}</FieldLabel>
            <Segmented
              value={scope}
              onChange={setScope}
              label={labels.fields.scope}
              wide
              options={[
                { value: "country", label: labels.scopes.country },
                { value: "chapter", label: labels.scopes.chapter },
              ]}
            />
          </Field>
        ) : null}

        <Field>
          <FieldLabel htmlFor={ownerId}>{create[scope]}</FieldLabel>
          <EntityCombobox
            key={scope}
            id={ownerId}
            items={scope === "country" ? countries : chapters}
            value={owner}
            onChange={(id) =>
              setOwners((current) => ({ ...current, [scope]: id }))
            }
            getLabel={(item) => item.name}
            renderItem={(item) => item.name}
            placeholder={
              scope === "country" ? create.pickCountry : create.pickChapter
            }
            empty={create.noMatch}
          />
          <FieldDescription>{create.scopeHint}</FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor={languageId}>{labels.fields.language}</FieldLabel>
          <NativeSelect
            id={languageId}
            value={locale}
            onChange={(event) =>
              setLocale(event.target.value as LanguageChoice)
            }
            className="h-11 border-line text-base"
          >
            {languageOptions(labels.browserLanguage).map((option) => (
              <NativeSelectOption
                key={option.value}
                value={option.value}
              >
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>

        <Field>
          <FieldLabel>{labels.fields.layout}</FieldLabel>
          <Segmented
            value={layout}
            onChange={setLayout}
            label={labels.fields.layout}
            wide
            options={EMBED_LAYOUTS.map((value) => ({
              value,
              label: labels.layouts[value],
            }))}
          />
          <LayoutSketch layout={layout} />
        </Field>
      </form>
    </AppDrawer>
  );
}
