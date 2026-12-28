import type { Dictionary } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";

export type CancelSpotLabels =
  Dictionary["passenger"]["rides"]["detail"]["cancelRide"];

export function cancelSpotLabels(
  copy: CancelSpotLabels,
  seatedRiderIds: string[],
  ownRiderIds: ReadonlySet<string>,
  language: Locale,
): CancelSpotLabels {
  const who =
    seatedRiderIds.length > 1
      ? "several"
      : seatedRiderIds.every((id) => ownRiderIds.has(id))
        ? "own"
        : "single";
  const say = (template: string) => formatMessage(template, { who }, language);
  return {
    label: say(copy.label),
    title: say(copy.title),
    body: say(copy.body),
    confirm: say(copy.confirm),
    cancel: say(copy.cancel),
    done: say(copy.done),
  };
}
