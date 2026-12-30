import { isMissingRelation } from "@/lib/domain-error";
import { recordEventInput } from "./schemas";
import type { RecordEventInput } from "./schemas";
import {
  findEventsOfChapter,
  findEventsOfChapters,
  findEventsOfEmbed,
  findEventsOfPassenger,
  findEventsOfUser,
  insertEvent,
  insertEvents,
} from "./events";

export type ActivityEvent = Awaited<
  ReturnType<typeof findEventsOfUser>
>[number];

const rowOf = (input: RecordEventInput) => {
  const {
    userId,
    type,
    actorUserId,
    chapterId,
    passengerId,
    embedId,
    payload,
  } = recordEventInput.parse(input);
  return {
    userId,
    type,
    actorUserId: actorUserId ?? null,
    chapterId: chapterId ?? null,
    passengerId: passengerId ?? null,
    embedId: embedId ?? null,
    payload,
  };
};

export async function record(input: RecordEventInput) {
  const row = rowOf(input);
  try {
    return await insertEvent(row);
  } catch (error) {
    const actorMayBeDeleted = row.actorUserId && isMissingRelation(error);
    if (!actorMayBeDeleted) throw error;
    return insertEvent({ ...row, actorUserId: null });
  }
}

/** Several lines about one happening, written together or not at all. */
export const recordMany = (inputs: RecordEventInput[]) =>
  insertEvents(inputs.map(rowOf));

export const listForUser = (
  userId: string,
  {
    chapterIds,
    includeGlobal = false,
    take,
  }: { chapterIds: string[]; includeGlobal?: boolean; take: number },
) => findEventsOfUser(userId, chapterIds, includeGlobal, take);

export const listForChapter = (chapterId: string, take: number) =>
  findEventsOfChapter(chapterId, take);

export const listForChapters = async (chapterIds: string[], take: number) =>
  chapterIds.length ? findEventsOfChapters(chapterIds, take) : [];

/** The history of a rider without an account of their own. */
export const listForPassenger = (passengerId: string, take: number) =>
  findEventsOfPassenger(passengerId, take);

export const listForEmbed = (embedId: string, take: number) =>
  findEventsOfEmbed(embedId, take);
