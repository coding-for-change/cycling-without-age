import {
  resolveChapterTimeZone,
  timeZoneForCoordinates,
} from "@/lib/time-zone";
import { DomainError, mapping } from "@/lib/domain-error";
import { transaction } from "@/lib/events";
import { distanceMeters, type Coords } from "@/lib/geo";
import { parsePhone } from "@/lib/identity";
import {
  chapterInput,
  chapterSettingsInput,
  closureInput,
  operatingHoursInput,
  chapterUpdateInput,
  countryInput,
  countryUpdateInput,
  DEFAULT_CHAPTER_SETTINGS,
} from "./schemas";
import type {
  ChapterInput,
  ChapterSettings,
  ChapterSettingsInput,
  ChapterUpdateInput,
  ClosureInput,
  CountryInput,
  CountryUpdateInput,
  OperatingHoursInput,
} from "./schemas";
import type { BookingPolicy } from "@/lib/booking-windows";
import { NO_HOURS, type OperatingHours } from "@/lib/operating-hours";
import {
  deleteClosure,
  findClosures,
  findOperatingWindows,
  replaceOperatingWindows,
  upsertClosure,
} from "./services/operating-hours";
import {
  deleteCountryAdmin,
  deleteCountryById,
  findCountries,
  findCountryScopes,
  findCountryAdmin,
  findCountryAdmins,
  findCountryAdminsOf,
  findCountryAdminsOfCountries,
  findCountryByCode,
  findCountryById,
  findCountryFootprints,
  insertCountry,
  insertCountryAdmin,
  updateCountryById,
} from "./services/countries";
import {
  findChapterSettings,
  findChapterSettingsOf,
  upsertChapterSettings,
} from "./services/settings";
import {
  deleteChapterById,
  findBannerFile,
  findChapterById,
  findChaptersByIds,
  findChapterBySlug,
  findChapterTimeZones,
  findChapterCountryId,
  findChapterCountryIds,
  findChapterFootprint,
  findChapterReportMeta,
  findChapters,
  findChapterScopes,
  insertChapter,
  updateChapterById,
} from "./services/chapters";

export const listCountries = () => findCountries();
export const getCountry = (id: string) => findCountryById(id);
export const getCountryByCode = (code: string) =>
  findCountryByCode(code.toUpperCase());

export const createCountry = (input: CountryInput) =>
  mapping(() => insertCountry(countryInput.parse(input)), {
    unique: "codeTaken",
  });

export async function updateCountry(id: string, input: CountryUpdateInput) {
  const data = countryUpdateInput.parse(input);
  if (data.code) {
    const clash = await findCountryByCode(data.code);
    if (clash && clash.id !== id) throw new DomainError("codeTaken");
  }
  return mapping(() => updateCountryById(id, data), { unique: "codeTaken" });
}

export const listCountryAdmins = (countryId: string) =>
  findCountryAdmins(countryId);
export const listCountriesAdministeredBy = async (userId: string) =>
  (await findCountryAdminsOf(userId)).map((row) => row.countryId);

export async function appointCountryAdmin(
  userId: string,
  countryId: string,
  actorUserId: string,
  { viaInvite = false }: { viaInvite?: boolean } = {},
) {
  if (!(await findCountryById(countryId)))
    throw new DomainError("unknownCountry");

  return transaction(async (tx, emit) => {
    if (await findCountryAdmin(userId, countryId, tx)) return false;
    await insertCountryAdmin(userId, countryId, tx);
    await emit({
      type: "countryAdmin.appointed",
      countryId,
      userId,
      actorUserId,
      viaInvite,
    });
    return true;
  });
}

export function removeCountryAdmin(
  userId: string,
  countryId: string,
  actorUserId: string,
) {
  return transaction(async (tx, emit) => {
    const { count } = await deleteCountryAdmin(userId, countryId, tx);
    if (count === 0) return false;
    await emit({
      type: "countryAdmin.removed",
      countryId,
      userId,
      actorUserId,
    });
    return true;
  });
}

export type CountryFootprint = {
  chapters: number;
  admins: number;
  members: number;
  passengers: number;
  rides: number;
};

type ChapterCounts = { members: number; passengers: number; rides: number };

const toFootprint = (row: {
  _count: { chapters: number; admins: number };
  chapters: { _count: ChapterCounts }[];
}): CountryFootprint => {
  const total = (key: keyof ChapterCounts) =>
    row.chapters.reduce((sum, chapter) => sum + chapter._count[key], 0);
  return {
    chapters: row._count.chapters,
    admins: row._count.admins,
    members: total("members"),
    passengers: total("passengers"),
    rides: total("rides"),
  };
};

export async function listCountryFootprints(ids: string[]) {
  const rows = await findCountryFootprints(ids);
  return new Map(rows.map((row) => [row.id, toFootprint(row)]));
}

export async function listAdminsByCountry(countryIds: string[]) {
  const rows = await findCountryAdminsOfCountries(countryIds);
  const grouped = new Map<
    string,
    { userId: string; name: string; email: string }[]
  >();
  for (const row of rows) {
    const list = grouped.get(row.countryId) ?? [];
    list.push({
      userId: row.userId,
      name: row.user.name,
      email: row.user.email,
    });
    grouped.set(row.countryId, list);
  }
  return grouped;
}

export const deleteCountry = (id: string) => deleteCountryById(id);

type Chapter = NonNullable<Awaited<ReturnType<typeof getChapter>>>;

const LOCATION = ["latitude", "longitude", "address"] as const;
const VALUE_MAX = 120;

const shown = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "";
  const text = String(value);
  return text.length > VALUE_MAX ? `${text.slice(0, VALUE_MAX - 1)}…` : text;
};

const locationText = (row: {
  address?: string | null;
  latitude?: number;
  longitude?: number;
}) =>
  row.address ||
  (row.latitude !== undefined && row.longitude !== undefined
    ? `${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)}`
    : "");

export function diffChapter(
  before: Chapter,
  input: ChapterUpdateInput,
): { field: string; from?: string; to?: string }[] {
  const changes: { field: string; from?: string; to?: string }[] = [];
  const moved = LOCATION.some(
    (key) => input[key] !== undefined && input[key] !== before[key],
  );
  if (moved) {
    changes.push({
      field: "location",
      from: locationText(before),
      to: locationText({
        address: input.address === undefined ? before.address : input.address,
        latitude: input.latitude ?? before.latitude,
        longitude: input.longitude ?? before.longitude,
      }),
    });
  }
  for (const [field, next] of Object.entries(input)) {
    if (next === undefined) continue;
    if ((LOCATION as readonly string[]).includes(field)) continue;
    if (field === "bannerFileId") {
      if (next !== before.bannerFileId) changes.push({ field });
      continue;
    }
    const previous = before[field as keyof Chapter];
    if (shown(previous) === shown(next)) continue;
    changes.push({ field, from: shown(previous), to: shown(next) });
  }
  return changes;
}

export const listChapters = (countryId?: string) => findChapters(countryId);
export const listChapterScopes = () => findChapterScopes();
export const listCountryScopes = () => findCountryScopes();
export const getChapter = (id: string) => findChapterById(id);

export const getChapters = async (ids: string[]) =>
  ids.length === 0 ? [] : findChaptersByIds(ids);
export const getChapterBySlug = (slug: string) => findChapterBySlug(slug);

export const getChapterCountryId = async (id: string) =>
  (await findChapterCountryId(id))?.countryId ?? null;

export const isSlugAvailable = async (slug: string) =>
  chapterInput.shape.slug.safeParse(slug).success &&
  !(await findChapterBySlug(slug));

export type ChapterFootprint = {
  members: number;
  passengers: number;
  rides: number;
  pendingApplications: number;
};

export async function getChapterFootprint(
  id: string,
): Promise<ChapterFootprint | null> {
  const row = await findChapterFootprint(id);
  if (!row) return null;
  return {
    members: row._count.members,
    passengers: row._count.passengers,
    rides: row._count.rides,
    pendingApplications: row._count.applications,
  };
}

export const deleteChapter = (id: string) => deleteChapterById(id);

export async function createChapter(input: ChapterInput) {
  const data = chapterInput.parse(input);
  const country = await findCountryById(data.countryId);
  if (!country) throw new DomainError("unknownCountry");
  if (await findChapterBySlug(data.slug)) throw new DomainError("slugTaken");
  // Ride times render in the chapter's zone, so the column is NOT NULL. The pin
  // decides it — a country is the wrong unit, since the US, Canada, Australia,
  // Spain and Portugal all span more than one zone.
  const timeZone =
    data.timeZone ??
    resolveChapterTimeZone({
      latitude: data.latitude,
      longitude: data.longitude,
      countryCode: country.code,
    });
  // The pre-check loses a race; the unique index does not.
  return mapping(() => insertChapter({ ...data, timeZone }), {
    unique: "slugTaken",
  });
}

/**
 * The pin decides the zone, so moving the pin re-derives it. Almost every pin
 * move is a small correction inside one zone, where this changes nothing; the
 * case it exists for is a chapter first pinned on the wrong side of a border.
 *
 * An explicit `timeZone` in the input always wins — that is an admin
 * overruling the map, which is the whole reason the column is editable. The
 * change is never silent either way: `diffChapter` gives it its own line in the
 * chapter's history.
 */
export function withDerivedTimeZone(
  input: ChapterUpdateInput,
): ChapterUpdateInput {
  if (input.timeZone !== undefined) return input;
  if (input.latitude === undefined || input.longitude === undefined)
    return input;

  const timeZone = timeZoneForCoordinates(input.latitude, input.longitude);
  return timeZone ? { ...input, timeZone } : input;
}

/** A new picture has to be the actor's own upload, and nobody else's picture. */
async function assertOwnBanner(
  chapterId: string,
  fileId: string,
  actorUserId: string,
) {
  const file = await findBannerFile(fileId);
  if (file?.chapterBanner?.id === chapterId) return;
  if (
    !file ||
    file.kind !== "chapterBanner" ||
    file.chapterBanner ||
    file.uploadedByUserId !== actorUserId
  )
    throw new DomainError("invalidFile");
}

export async function updateChapter(
  id: string,
  input: ChapterUpdateInput,
  actorUserId: string,
) {
  const data = chapterUpdateInput.parse(input);
  if (data.bannerFileId)
    await assertOwnBanner(id, data.bannerFileId, actorUserId);
  return updateChapterById(id, data);
}

export async function publicBanner(fileId: string) {
  const file = await findBannerFile(fileId);
  return file?.kind === "chapterBanner" && file.chapterBanner
    ? { id: file.id, key: file.key, mime: file.mime }
    : null;
}

export const getSettings = async (
  chapterId: string,
): Promise<ChapterSettings> =>
  (await findChapterSettings(chapterId)) ?? DEFAULT_CHAPTER_SETTINGS;

/** Every chapter asked about gets an answer, the defaults when it saved none. */
export async function getSettingsOf(
  chapterIds: string[],
): Promise<Map<string, ChapterSettings>> {
  const saved = chapterIds.length
    ? await findChapterSettingsOf([...new Set(chapterIds)])
    : [];
  const byChapter = new Map(
    saved.map(({ chapterId, ...settings }) => [chapterId, settings]),
  );
  return new Map(
    chapterIds.map((chapterId) => [
      chapterId,
      byChapter.get(chapterId) ?? DEFAULT_CHAPTER_SETTINGS,
    ]),
  );
}

export async function updateSettings(
  chapterId: string,
  input: ChapterSettingsInput,
): Promise<ChapterSettings> {
  const chapter = await findChapterCountryId(chapterId);
  if (!chapter) throw new DomainError("unknownChapter");
  const data = chapterSettingsInput.parse(input);
  if (data.phoneNumber) {
    const country = await findCountryById(chapter.countryId);
    data.phoneNumber = parsePhone(data.phoneNumber, country?.code);
    if (!data.phoneNumber) throw new DomainError("invalidPhone");
  }
  return upsertChapterSettings(chapterId, data);
}

export type NearestChapter = {
  chapter: Awaited<ReturnType<typeof findChapterById>> & object;
  distanceMeters: number;
  inRange: boolean;
};

export async function nearestChapter(
  here: Coords,
): Promise<NearestChapter | null> {
  const all = await findChapters();
  let best: NearestChapter | null = null;

  for (const chapter of all) {
    const metres = distanceMeters(here, {
      lat: chapter.latitude,
      lng: chapter.longitude,
    });
    if (best && metres >= best.distanceMeters) continue;
    best = {
      chapter,
      distanceMeters: metres,
      inRange: metres <= chapter.serviceRadiusKm * 1000,
    };
  }
  return best;
}

/**
 * The zones the chapters in scope keep. A calendar spanning several chapters
 * has no single right clock, so the caller renders in the common zone when
 * they agree and names the one it picked when they do not.
 */
export const getChapterTimeZones = (ids: string[]) =>
  ids.length ? findChapterTimeZones(ids) : Promise.resolve([]);

export const listChapterReportMeta = (ids: string[]) =>
  ids.length ? findChapterReportMeta(ids) : Promise.resolve([]);

const DAY_MS = 24 * 60 * 60 * 1000;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

const dateOf = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const closuresFrom = (from?: Date) =>
  dateOf(isoDate(new Date((from ?? new Date()).getTime() - DAY_MS)));

async function requireChapter(chapterId: string) {
  if (!(await findChapterCountryId(chapterId)))
    throw new DomainError("unknownChapter");
}

export async function listOperatingWindows(chapterId: string) {
  return (await findOperatingWindows([chapterId])).map(
    ({ weekday, startMinute, endMinute }) => ({
      weekday,
      startMinute,
      endMinute,
    }),
  );
}

export async function setOperatingWindows(
  chapterId: string,
  input: OperatingHoursInput,
) {
  const windows = operatingHoursInput.parse(input);
  await requireChapter(chapterId);
  await replaceOperatingWindows(chapterId, windows);
  return listOperatingWindows(chapterId);
}

export type ChapterClosureRow = {
  id: string;
  date: string;
  reason: string | null;
};

export async function listClosures(
  chapterId: string,
  from?: Date,
): Promise<ChapterClosureRow[]> {
  return (await findClosures([chapterId], closuresFrom(from))).map(
    (closure) => ({
      id: closure.id,
      date: isoDate(closure.date),
      reason: closure.reason,
    }),
  );
}

export async function addClosure(chapterId: string, input: ClosureInput) {
  const { date, reason } = closureInput.parse(input);
  await requireChapter(chapterId);
  const closure = await upsertClosure(chapterId, dateOf(date), reason ?? null);
  return { id: closure.id, date, reason: closure.reason };
}

export async function removeClosure(chapterId: string, closureId: string) {
  const { count } = await deleteClosure(chapterId, closureId);
  if (count === 0) throw new DomainError("notFound");
}

export type ChapterHours = OperatingHours & {
  closureReasons: Record<string, string | null>;
};

export async function getOperatingHoursOf(
  chapterIds: string[],
  from?: Date,
): Promise<Map<string, ChapterHours>> {
  if (!chapterIds.length) return new Map();
  const [windows, closures] = await Promise.all([
    findOperatingWindows(chapterIds),
    findClosures(chapterIds, closuresFrom(from)),
  ]);
  return new Map(
    chapterIds.map((chapterId) => {
      const own = closures.filter((closure) => closure.chapterId === chapterId);
      return [
        chapterId,
        {
          windows: windows
            .filter((window) => window.chapterId === chapterId)
            .map(({ weekday, startMinute, endMinute }) => ({
              weekday,
              startMinute,
              endMinute,
            })),
          closures: own.map((closure) => isoDate(closure.date)),
          closureReasons: Object.fromEntries(
            own.map((closure) => [isoDate(closure.date), closure.reason]),
          ),
        },
      ];
    }),
  );
}

export async function getOperatingHours(
  chapterId: string,
  from?: Date,
): Promise<OperatingHours> {
  const hours = (await getOperatingHoursOf([chapterId], from)).get(chapterId);
  return hours
    ? { windows: hours.windows, closures: hours.closures }
    : NO_HOURS;
}

/**
 * What the chapter takes Ride Requests for from `now` on: its riding hours
 * and closures, and the lead time, horizon and ride length it set.
 */
export async function getBookingPolicy(chapterId: string, now: Date) {
  const [settings, hours] = await Promise.all([
    getSettings(chapterId),
    getOperatingHours(chapterId, now),
  ]);
  const policy: BookingPolicy = {
    leadTimeHours: settings.bookingLeadTimeHours,
    horizonDays: settings.bookingHorizonDays,
    rideMinutes: settings.defaultRideMinutes,
  };
  return { settings, hours, policy };
}

export const getChapterCountryIds = async (
  ids: string[],
): Promise<Map<string, string | null>> => {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await findChapterCountryIds(unique);
  return new Map(rows.map((row) => [row.id, row.countryId]));
};
