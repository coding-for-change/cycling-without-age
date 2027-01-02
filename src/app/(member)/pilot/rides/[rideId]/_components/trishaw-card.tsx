import type { ReactNode } from "react";
import { Accessibility, Armchair } from "lucide-react";
import { RichText } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import type { TrishawGuide } from "@/features/fleet";
import { FileImage } from "@/features/fleet/components/file-image";
import { StorageAccessCard } from "@/features/fleet/components/storage-access-card";
import { storageAccessLabels } from "@/features/fleet/components/strings";
import type { Locale } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import type { pickupView } from "@/use-cases/finish-ride";
import { ManualLink } from "./manual-link";
import { TrishawDetails } from "./trishaw-details";

export type PickupPlace = NonNullable<
  Awaited<ReturnType<typeof pickupView>>
>[number];

type Shared = { trishaw: TrishawGuide; dict: Dictionary; words: Locale };

/**
 * One trishaw of the pilot's ride. `place` is only there once the pickup pack
 * is open to this pilot; until then the card says nothing about where it waits.
 */
export function TrishawCard({
  trishaw,
  place,
  dict,
  words,
}: Shared & { place: PickupPlace | null }) {
  const { model } = trishaw;
  const strings = dict.pilot.rides.detail;
  const { common } = dict.fleet;
  const teaser = trishaw.description ?? model?.description;
  const hasDetails =
    model !== null ||
    trishaw.description !== null ||
    trishaw.photoFileIds.length > 0;
  const facts = model
    ? [
        model.name,
        formatMessage(common.seats, { count: model.seats }, words),
        model.wheelchair ? common.wheelchair : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <li className="overflow-hidden rounded-2xl border border-line">
      <div className="group relative flex items-center gap-3 p-4 transition-colors has-[button]:items-start has-[button]:hover:bg-canvas-deep motion-reduce:transition-none">
        <FileImage
          fileId={trishaw.photoFileIds[0]}
          alt=""
          className="size-16 shrink-0 rounded-xl"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-3">
          <h3 className="max-w-full truncate text-base font-medium">
            {trishaw.name}
          </h3>
          {facts ? (
            <p className="text-2sm text-ink-soft sm:col-span-2">{facts}</p>
          ) : null}
          {teaser ? (
            <RichText
              text={teaser}
              variant="preview"
              className="line-clamp-2 text-2sm sm:col-span-2"
            />
          ) : null}
          {trishaw.status !== "active" ? (
            <Badge
              variant="outline"
              className="border-line text-ink-soft sm:col-span-2"
            >
              {dict.calendar.trishawStatuses[trishaw.status]}
            </Badge>
          ) : null}
          {hasDetails ? (
            <TrishawDetails
              name={trishaw.name}
              model={model?.name ?? null}
              label={strings.trishawDetails.open}
            >
              <TrishawGuideBody
                trishaw={trishaw}
                dict={dict}
                words={words}
              />
            </TrishawDetails>
          ) : null}
        </div>
      </div>
      {place ? (
        <div className="flex flex-col gap-4 border-t border-line p-4">
          <h4 className="text-sm font-semibold">{strings.pickup.title}</h4>
          {place.location ? (
            <StorageAccessCard
              location={place.location}
              pool={place.location.kind === "pool"}
              withReturn={false}
              labels={{ ...storageAccessLabels(dict), pool: common.pool }}
              words={words}
            />
          ) : (
            <p className="text-2sm text-ink-soft">
              {dict.fleet.finish.noLocation}
            </p>
          )}
        </div>
      ) : null}
    </li>
  );
}

function TrishawGuideBody({ trishaw, dict, words }: Shared) {
  const { model } = trishaw;
  const { common, types } = dict.fleet;
  const labels = dict.fleet.trishaws.detail;

  return (
    <div className="flex flex-col gap-5">
      <Photos
        fileIds={trishaw.photoFileIds}
        alt={formatMessage(types.photoAlt, { name: trishaw.name }, words)}
      />
      {model ? (
        <dl className="grid grid-cols-2 gap-3">
          <Fact
            icon={<Armchair />}
            label={labels.seats}
            value={String(model.seats)}
          />
          <Fact
            icon={<Accessibility />}
            label={labels.wheelchair}
            value={model.wheelchair ? labels.yes : labels.no}
          />
        </dl>
      ) : null}
      {model?.manualFileId ? (
        <ManualLink
          fileId={model.manualFileId}
          name={common.manual.name}
          open={common.manual.open}
          failed={dict.pilot.rides.detail.trishawDetails.manualFailed}
        />
      ) : null}
      {trishaw.description ? (
        <Story
          title={labels.note}
          text={trishaw.description}
        />
      ) : null}
      {model?.description ? (
        <Story
          title={labels.modelDescription}
          text={model.description}
        />
      ) : null}
    </div>
  );
}

function Photos({ fileIds, alt }: { fileIds: string[]; alt: string }) {
  if (fileIds.length < 2)
    return (
      <FileImage
        fileId={fileIds[0]}
        alt={alt}
        className={
          fileIds.length
            ? "aspect-4/3 w-full rounded-2xl"
            : "aspect-3/1 w-full rounded-2xl"
        }
      />
    );

  return (
    <div
      data-vaul-no-drag
      className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 md:-mx-6 md:scroll-px-6 md:px-6"
    >
      {fileIds.map((fileId) => (
        <FileImage
          key={fileId}
          fileId={fileId}
          alt={alt}
          className="aspect-4/3 w-11/12 shrink-0 snap-start rounded-2xl"
        />
      ))}
    </div>
  );
}

function Fact({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-canvas-deep p-3 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-ink-soft">
      {icon}
      <div className="flex min-w-0 flex-col">
        <dt className="text-2sm text-ink-soft">{label}</dt>
        <dd className="font-medium">{value}</dd>
      </div>
    </div>
  );
}

function Story({ title, text }: { title: string; text: string }) {
  return (
    <section className="flex flex-col gap-1.25">
      <h3 className="text-sm font-semibold">{title}</h3>
      <RichText
        text={text}
        className="text-sm"
      />
    </section>
  );
}
