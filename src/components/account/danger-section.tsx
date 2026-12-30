"use client";

import { useState } from "react";
import { LogOut, Trash2 } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import {
  SettingsGroup,
  SettingsItem,
  SettingsRow,
  SettingsRowButton,
} from "@/components/settings-group";
import {
  finishSignOut,
  forgetDevice,
  useSignOut,
} from "@/components/sign-out-button";
import { deleteOwnAccountAction } from "@/features/accounts/actions";
import { formatList, wordsLocale } from "@/lib/format";
import { formatMessage } from "@/lib/i18n/format";
import { withPasskeyStepUp } from "@/lib/passkey-client";
import { HandOverStep, type PickedSuccessors } from "./hand-over-step";
import type { AccountData } from "./types";

function deletionConsequences(
  { strings, language, adminDeparture, ridersRemovedWithAccount }: AccountData,
  successors: { name: string; chapterName: string }[],
  chaptersWithoutSuccessor: string[],
) {
  const copy = strings.danger.delete;
  const list = (names: string[]) => formatList(names, wordsLocale(language));
  const sentence = (template: string, names: string[]) =>
    names.length > 0 &&
    formatMessage(
      template,
      { names: list(names), count: names.length },
      language,
    );

  return [
    adminDeparture.isSuperadmin && copy.superadminRole,
    sentence(copy.adminRole, adminDeparture.administers),
    ...successors.map(({ name, chapterName }) =>
      formatMessage(copy.successor, { name, chapter: chapterName }, language),
    ),
    sentence(copy.chaptersWithoutAdmin, [
      ...adminDeparture.chaptersWithoutAdmin,
      ...chaptersWithoutSuccessor,
    ]),
    sentence(copy.countriesWithoutAdmin, adminDeparture.countriesWithoutAdmin),
    sentence(
      copy.riders,
      ridersRemovedWithAccount.map(({ name }) => name),
    ),
  ].filter((line) => line !== false);
}

export function DangerSection({
  data,
  label,
}: {
  data: AccountData;
  label?: string;
}) {
  const { signOut, pending } = useSignOut();
  const [picked, setPicked] = useState<PickedSuccessors>({});
  const strings = data.strings.danger.delete;
  const riders = data.ridersRemovedWithAccount;
  const { isLastSuperadmin, chaptersToHandOver } = data.adminDeparture;
  const successors = chaptersToHandOver.flatMap((chapter) => {
    const person = picked[chapter.chapterId];
    return person ? [{ ...chapter, ...person }] : [];
  });
  const chaptersWithoutSuccessor = chaptersToHandOver
    .filter(({ chapterId }) => !picked[chapterId])
    .map(({ chapterName }) => chapterName);
  const labels = riders.length
    ? { ...strings, body: strings.bodyWithRiders }
    : strings;

  const remove = async () => {
    await forgetDevice();
    return withPasskeyStepUp(() =>
      deleteOwnAccountAction({
        removeRiders: riders.map((rider) => rider.id),
        successors: successors.map(({ chapterId, userId }) => ({
          chapterId,
          userId,
        })),
      }),
    );
  };

  return (
    <div className="grid min-w-0 gap-5">
      <SettingsGroup label={label}>
        <SettingsRow
          icon={LogOut}
          tone="destructive"
          label={data.signOutLabel}
          disabled={pending}
          onClick={signOut}
        />
      </SettingsGroup>
      <SettingsGroup
        footer={
          isLastSuperadmin ? strings.lastSuperadmin : data.strings.danger.body
        }
      >
        {isLastSuperadmin ? (
          <SettingsRow
            icon={Trash2}
            tone="destructive"
            label={labels.open}
            disabled
          />
        ) : (
          <SettingsItem>
            <ConfirmDeleteDialog
              name={data.profile.name}
              consequences={deletionConsequences(
                data,
                successors,
                chaptersWithoutSuccessor,
              )}
              labels={labels}
              locale={data.language}
              cancel={data.cancelLabel}
              action={remove}
              onDone={() => void finishSignOut()}
              trigger={
                <SettingsRowButton
                  icon={Trash2}
                  tone="destructive"
                  label={labels.open}
                />
              }
              stepBefore={
                chaptersToHandOver.length
                  ? (onContinue) => (
                      <HandOverStep
                        chapters={chaptersToHandOver}
                        countriesWithoutAdmin={
                          data.adminDeparture.countriesWithoutAdmin
                        }
                        picked={picked}
                        onChange={setPicked}
                        chaptersWithoutSuccessor={formatList(
                          chaptersWithoutSuccessor,
                          wordsLocale(data.language),
                        )}
                        onContinue={onContinue}
                        strings={strings.handOver}
                        cancel={data.cancelLabel}
                        language={data.language}
                      />
                    )
                  : undefined
              }
            />
          </SettingsItem>
        )}
      </SettingsGroup>
    </div>
  );
}
