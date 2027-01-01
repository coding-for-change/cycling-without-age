"use client";

import { useId, type ReactNode } from "react";
import { ICONS } from "@/components/icons";
import { updateEmbedAction } from "@/features/embeds/actions";
import {
  EMBED_LAYOUTS,
  EMBED_NAME_MAX,
  type EmbedLayout,
  type EmbedScope,
} from "@/features/embeds/schemas";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/locales";
import {
  DetailEditorShell,
  DetailHeader,
  DetailHeaderActions,
  DetailMediaIcon,
  DetailMeta,
} from "../../../_components/detail-page";
import { DetailTitle } from "../../../_components/detail-title";
import { fieldLabels } from "../../../_components/field-labels";
import {
  OptimisticPropertySelect,
  PropertySwitch,
} from "../../../_components/optimistic-properties";
import {
  PropertyList,
  PropertyRow,
  PropertyValue,
} from "../../../_components/properties";
import { SidePanel } from "../../../_components/side-panel";
import {
  BROWSER_LANGUAGE,
  languageOptions,
  localeOf,
} from "../../_components/language-options";

const EMPTY = "–";

export function EmbedEditor({
  id,
  name,
  scope,
  owner,
  locale,
  layout,
  showPastPhotos,
  createdBy,
  created,
  language,
  labels,
  trash,
  children,
}: {
  id: string;
  name: string;
  scope: EmbedScope;
  owner: string;
  locale: Locale | null;
  layout: EmbedLayout;
  showPastPhotos: boolean;
  createdBy: string | null;
  created: string;
  language: Locale;
  labels: Dictionary["admin"]["embeds"];
  trash: ReactNode;
  children: ReactNode;
}) {
  const languageId = useId();
  const layoutId = useId();
  const photosId = useId();
  const photosHintId = useId();
  const { detail, fields } = labels;
  const field = fieldLabels(
    { ...detail, saved: detail.savedToast, invalid: labels.errors.generic },
    labels.errors,
  );
  const save = (input: Parameters<typeof updateEmbedAction>[1]) =>
    updateEmbedAction(id, input);

  return (
    <DetailEditorShell
      header={
        <DetailHeader
          media={<DetailMediaIcon icon={ICONS.embeds} />}
          title={
            <DetailTitle
              value={name}
              label={fields.name}
              maxLength={EMBED_NAME_MAX}
              onSave={(next) => save({ name: next })}
              labels={field}
            />
          }
          aside={
            <DetailHeaderActions
              saveStatus={{
                labels: { saving: detail.saving, saved: detail.saved },
                words: language,
              }}
            />
          }
        >
          <DetailMeta>
            {labels.scopes[scope]}
            {owner}
          </DetailMeta>
        </DetailHeader>
      }
      panels={
        <>
          <SidePanel title={detail.properties}>
            <PropertyList>
              <PropertyRow label={fields.scope}>
                <PropertyValue>{owner}</PropertyValue>
              </PropertyRow>
              <PropertyRow
                label={fields.language}
                htmlFor={languageId}
              >
                <OptimisticPropertySelect
                  id={languageId}
                  value={locale ?? BROWSER_LANGUAGE}
                  options={languageOptions(labels.browserLanguage)}
                  onSave={(next) => save({ locale: localeOf(next) })}
                  labels={field}
                />
              </PropertyRow>
              <PropertyRow
                label={fields.layout}
                htmlFor={layoutId}
              >
                <OptimisticPropertySelect
                  id={layoutId}
                  value={layout}
                  options={EMBED_LAYOUTS.map((value) => ({
                    value,
                    label: labels.layouts[value],
                  }))}
                  onSave={(next) => save({ layout: next })}
                  labels={field}
                />
              </PropertyRow>
              <PropertyRow label={detail.createdBy}>
                <PropertyValue muted={!createdBy}>
                  {createdBy ?? EMPTY}
                </PropertyValue>
              </PropertyRow>
              <PropertyRow label={fields.created}>
                <PropertyValue>{created}</PropertyValue>
              </PropertyRow>
            </PropertyList>
            <div className="grid gap-1 border-t border-line pt-3">
              <div className="flex items-center justify-between gap-3 text-2sm">
                <label htmlFor={photosId}>{detail.pastPhotos}</label>
                <PropertySwitch
                  id={photosId}
                  value={showPastPhotos}
                  label={detail.pastPhotos}
                  describedBy={photosHintId}
                  onSave={(next) => save({ showPastPhotos: next })}
                  labels={field}
                />
              </div>
              <p
                id={photosHintId}
                className="text-xs text-ink-soft"
              >
                {detail.pastPhotosHint}
              </p>
            </div>
          </SidePanel>
          <SidePanel title={detail.danger}>
            <p className="text-xs text-ink-soft">{detail.dangerHint}</p>
            {trash}
          </SidePanel>
        </>
      }
    >
      {children}
    </DetailEditorShell>
  );
}
