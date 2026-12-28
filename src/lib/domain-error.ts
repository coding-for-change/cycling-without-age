import { unstable_rethrow } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { Prisma } from "@/generated/prisma/client";
import { serializeError } from "@/lib/observability/errors";
import { logger } from "@/lib/observability/logger";

export type DomainErrorCode =
  | "aboveThreshold"
  | "adminNotApplied"
  | "alreadyAdmin"
  | "alreadyCleared"
  | "alreadyDecided"
  | "alreadyHasAccount"
  | "alreadyHasPassenger"
  | "alreadyMember"
  | "alreadyPilot"
  | "alreadyReported"
  | "alreadyRequested"
  | "announcementOnly"
  | "beyondHorizon"
  | "cannotLeaveDirect"
  | "cannotLeaveRide"
  | "capacityBelowRoster"
  | "capacityRequired"
  | "checkInClosed"
  | "closedDate"
  | "codeTaken"
  | "contentGone"
  | "courseEmpty"
  | "courseFull"
  | "courseLanguageTaken"
  | "defaultLocation"
  | "destinationRequired"
  | "editWindowClosed"
  | "elementKindMismatch"
  | "familyNotAllowed"
  | "flaggedWord"
  | "eventsOnly"
  | "frameNumberLocked"
  | "frameNumberTaken"
  | "frozen"
  | "healthConsentRequired"
  | "invalidFile"
  | "invalidPhone"
  | "inviteClosed"
  | "inviteExpired"
  | "invalidPromotion"
  | "lastAdmin"
  | "lastManager"
  | "lastSuperadmin"
  | "leadTime"
  | "legsOverlap"
  | "locationNotEmpty"
  | "managesRiders"
  | "notAssigned"
  | "notChapterMember"
  | "notEligible"
  | "noSuccessor"
  | "notFound"
  | "notMember"
  | "notOwnAccount"
  | "notOwner"
  | "notPilot"
  | "notReachable"
  | "noTrishawFree"
  | "otherLegScheduled"
  | "notSender"
  | "outsideHours"
  | "partOfRoundTrip"
  | "passengerChapterMismatch"
  | "passkeyRequired"
  | "photosEventOnly"
  | "pilotBooked"
  | "pilotNotReady"
  | "pilotsFull"
  | "pleasureLimit"
  | "quizAttemptClosed"
  | "quizFull"
  | "quizInvalid"
  | "quizLocked"
  | "poolInUse"
  | "requestNotPending"
  | "rideClosed"
  | "rideEndsBeforeStart"
  | "rideFull"
  | "rideFullyStaffed"
  | "rideNotCancelled"
  | "rideNotCompleted"
  | "rideNotStarted"
  | "rideTooLong"
  | "rideTooShort"
  | "riderBooked"
  | "riderNotInChapter"
  | "rosterChanged"
  | "scopeAmbiguous"
  | "sameManager"
  | "stillManaged"
  | "self"
  | "selfSignUpOff"
  | "selfChange"
  | "slugTaken"
  | "titleRequired"
  | "tooLong"
  | "tooManyManagers"
  | "tooManyMembers"
  | "tooManyPilots"
  | "tooManyRequests"
  | "tooLateToWithdraw"
  | "tooManyRiders"
  | "trishawBooked"
  | "trishawGrounded"
  | "trishawNotInChapter"
  | "trishawNotOnRide"
  | "trishawReserved"
  | "trishawUnavailable"
  | "typeInUse"
  | "typeNameTaken"
  | "unknownApplication"
  | "unknownChapter"
  | "unknownConversation"
  | "unknownCountry"
  | "unknownDamage"
  | "unknownEmbed"
  | "unknownLocation"
  | "unknownMessage"
  | "unknownPassenger"
  | "unavailable"
  | "unknownPerson"
  | "unknownPool"
  | "unknownReport"
  | "unknownRequest"
  | "unknownRide"
  | "unknownTrainingCourse"
  | "unknownTrainingLesson"
  | "unknownTrainingQuestion"
  | "unknownTrainingRequirement"
  | "unknownTrainingVideo"
  | "unknownTrishaw"
  | "unknownTrishawType"
  | "uploadRejected"
  | "videoInUse"
  | "videoNotAllowed"
  | "videoNotFailed"
  | "videoNotReady"
  | "videoNotUploading";

export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode) {
    super(code);
    this.name = "DomainError";
    this.code = code;
  }
}

export const domainCode = (error: unknown): DomainErrorCode | null =>
  error instanceof DomainError ? error.code : null;

export const actionFailure = <E extends string = never>(
  error: unknown,
  map: Partial<Record<DomainErrorCode, E>>,
): { ok: false; error: E | "generic" } => {
  unstable_rethrow(error);

  const code = domainCode(error);
  if (code === null) {
    logger.error({ err: serializeError(error) }, "unexpected action error");
    Sentry.captureException(error);
  }

  return { ok: false, error: (code && map[code]) || "generic" };
};

export type ActionResult<E extends string, T extends object = object> =
  ({ ok: true } & T) | { ok: false; error: E };

export function createAttempt<C extends DomainErrorCode>(
  codes: readonly C[],
  refresh: () => void,
) {
  const map: Partial<Record<DomainErrorCode, C>> = Object.fromEntries(
    codes.map((code) => [code, code]),
  );
  const failed = (error: unknown) => actionFailure<C>(error, map);
  async function attempt<T extends object = object>(
    run: () => Promise<T | void>,
    { revalidate = true }: { revalidate?: boolean } = {},
  ): Promise<ActionResult<C | "generic", T>> {
    try {
      const extra = await run();
      if (revalidate) refresh();
      return { ok: true, ...extra } as ActionResult<C | "generic", T>;
    } catch (error) {
      return failed(error);
    }
  }
  return { attempt, failed };
}

const prismaCode = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;

export const isUniqueViolation = (error: unknown) =>
  prismaCode(error) === "P2002";

export const isMissingRelation = (error: unknown) =>
  prismaCode(error) === "P2003";

export async function mapping<T>(
  run: () => Promise<T>,
  codes: { unique?: DomainErrorCode; missingRelation?: DomainErrorCode },
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (codes.unique && isUniqueViolation(error))
      throw new DomainError(codes.unique);
    if (codes.missingRelation && isMissingRelation(error))
      throw new DomainError(codes.missingRelation);
    throw error;
  }
}
