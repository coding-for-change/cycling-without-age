"use client";

import { useCallback, useId, useState } from "react";
import { TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { PeopleSearch, type FoundPerson } from "@/components/people-search";
import { PersonAvatar } from "@/components/person-avatar";
import { Button } from "@/components/ui/button";
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { searchSuccessorsAction } from "@/features/membership/actions";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import type { ChapterToHandOver } from "@/use-cases/admin-departure";
import type { AccountStrings } from "./types";

type HandOverStrings = AccountStrings["danger"]["delete"]["handOver"];

export type PickedSuccessors = Partial<Record<string, FoundPerson>>;

export function HandOverStep({
  chapters,
  countriesWithoutAdmin,
  picked,
  onChange,
  chaptersWithoutSuccessor,
  onContinue,
  strings,
  cancel,
  language,
}: {
  chapters: ChapterToHandOver[];
  countriesWithoutAdmin: string[];
  picked: PickedSuccessors;
  onChange: (picked: PickedSuccessors) => void;
  chaptersWithoutSuccessor: string;
  onContinue: () => void;
  strings: HandOverStrings;
  cancel: string;
  language: Locale;
}) {
  const [warning, setWarning] = useState(false);

  if (warning)
    return (
      <WithoutSuccessorWarning
        chapters={chaptersWithoutSuccessor}
        onBack={() => setWarning(false)}
        onContinue={onContinue}
        strings={strings.warning}
        language={language}
      />
    );

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <DialogHeader>
        <DialogTitle>{strings.title}</DialogTitle>
        <DialogDescription className="text-ink-soft">
          {strings.body}
        </DialogDescription>
      </DialogHeader>
      {chapters.map(({ chapterId, chapterName }) => (
        <SuccessorField
          key={chapterId}
          chapterId={chapterId}
          chapterName={chapterName}
          person={picked[chapterId]}
          onChange={(person) => onChange({ ...picked, [chapterId]: person })}
          strings={strings}
          language={language}
        />
      ))}
      {countriesWithoutAdmin.map((country) => (
        <div
          key={country}
          className="grid gap-1 text-sm"
        >
          <p className="font-medium">{country}</p>
          <p className="text-ink-soft">{strings.country}</p>
        </div>
      ))}
      <DialogFooter>
        <DialogClose asChild>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 border-line"
          >
            {cancel}
          </Button>
        </DialogClose>
        <Button
          type="button"
          className="min-h-11"
          onClick={() =>
            chaptersWithoutSuccessor ? setWarning(true) : onContinue()
          }
        >
          {strings.continue}
        </Button>
      </DialogFooter>
    </div>
  );
}

function SuccessorField({
  chapterId,
  chapterName,
  person,
  onChange,
  strings,
  language,
}: {
  chapterId: string;
  chapterName: string;
  person?: FoundPerson;
  onChange: (person?: FoundPerson) => void;
  strings: HandOverStrings;
  language: Locale;
}) {
  const id = useId();
  const showError = useCallback(
    () => toast.error(strings.failed),
    [strings.failed],
  );

  return (
    <Field>
      <FieldLabel htmlFor={id}>{chapterName}</FieldLabel>
      {person ? (
        <div className="flex min-h-11 min-w-0 items-center gap-3 rounded-lg bg-mint-tint pl-3 text-sm">
          <PersonAvatar
            svg={person.avatarSvg}
            size="sm"
          />
          <span className="min-w-0 flex-1 truncate font-medium">
            {person.name}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={formatMessage(
              strings.remove,
              { name: person.name },
              language,
            )}
            onClick={() => onChange(undefined)}
          >
            <X aria-hidden />
          </Button>
        </div>
      ) : (
        <PeopleSearch
          id={id}
          chapterId={chapterId}
          search={searchSuccessorsAction}
          placeholder={strings.search}
          strings={{ searching: strings.searching, noMatches: strings.empty }}
          onPick={onChange}
          onError={showError}
        />
      )}
    </Field>
  );
}

function WithoutSuccessorWarning({
  chapters,
  onBack,
  onContinue,
  strings,
  language,
}: {
  chapters: string;
  onBack: () => void;
  onContinue: () => void;
  strings: HandOverStrings["warning"];
  language: Locale;
}) {
  return (
    <div
      role="alert"
      className="grid min-w-0 gap-5"
    >
      <DialogHeader>
        <span className="mx-auto mb-1 grid size-11 place-items-center rounded-full bg-red-tint text-red-ink sm:mx-0">
          <TriangleAlert
            aria-hidden
            className="size-5"
          />
        </span>
        <DialogTitle>{strings.title}</DialogTitle>
        <DialogDescription className="text-ink-soft">
          {formatMessage(strings.body, { places: chapters }, language)}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 border-line"
          onClick={onContinue}
        >
          {strings.continue}
        </Button>
        <Button
          type="button"
          autoFocus
          className="min-h-11"
          onClick={onBack}
        >
          {strings.back}
        </Button>
      </DialogFooter>
    </div>
  );
}
