import { transaction } from "@/lib/events";
import type { OnboardingRole } from "@/lib/onboarding";
import {
  consentInput,
  homeInput,
  notificationPreferences as notificationPreferencesSchema,
  ownDetailsPatch,
  personalDetailsInput,
  residence as residenceSchema,
  termsAcceptance,
} from "./schemas";
import type {
  ConsentInput,
  HomeInput,
  NotificationPreferences,
  OwnDetailsPatchInput,
  PersonalDetailsInput,
  Residence,
  TermsAcceptance,
} from "./schemas";
import {
  countPasskeysOf,
  fillHelperRelationship,
  findAccessAccounts,
  findProfile,
  findProfiles,
  findProfilesByName,
  findUserIdByEmail,
  findUserIdByPhone,
  stampOnboarded,
  updateProfile,
} from "./services/profile";
import {
  findPasskeyVerifiedAt,
  stampPasskeyVerified,
} from "./services/sessions";
import {
  deleteSessionsOf,
  findSuspension,
  setSuspended,
} from "./services/suspension";

export type Profile = NonNullable<Awaited<ReturnType<typeof findProfile>>>;

export type ProfileSummary = Awaited<ReturnType<typeof findProfiles>>[number];

export const getProfile = (userId: string) => findProfile(userId);

export const countPasskeys = (userId: string) => countPasskeysOf(userId);

export const markSessionPasskeyVerified = (sessionId: string) =>
  stampPasskeyVerified(sessionId, new Date());

export const sessionPasskeyVerifiedAt = (sessionId: string) =>
  findPasskeyVerifiedAt(sessionId);

export const getProfiles = async (
  userIds: string[],
): Promise<ProfileSummary[]> => {
  const unique = [...new Set(userIds)];
  return unique.length === 0 ? [] : findProfiles(unique);
};

export const searchProfilesByName = (
  query: string,
  opts: { limit: number; excludeUserId: string },
) => findProfilesByName(query.trim(), opts.limit, opts.excludeUserId);

export const getUserIdByEmail = async (email: string) =>
  (await findUserIdByEmail(email.trim().toLowerCase()))?.id ?? null;

export const getUserIdByPhone = async (phone: string) =>
  (await findUserIdByPhone(phone.trim()))?.id ?? null;

export const setLocale = (userId: string, locale: string) =>
  updateProfile(userId, { locale });

export async function setResidence(
  userId: string,
  residence: Residence,
  home?: HomeInput,
) {
  const kind = residenceSchema.parse(residence);
  if (kind === "careHome") {
    return updateProfile(userId, {
      residence: "careHome",
      address: null,
      latitude: null,
      longitude: null,
    });
  }
  const { address, latitude, longitude } = homeInput.parse(home);
  return updateProfile(userId, {
    residence: "home",
    address,
    latitude,
    longitude,
  });
}

export async function recordConsent(userId: string, input: ConsentInput) {
  const { safety, privacyVersion, termsVersion } = consentInput.parse(input);

  const existing = await findProfile(userId);
  const now = new Date();
  const firstTime = !existing?.privacyReadAt;
  return updateProfile(userId, {
    ...(firstTime ? { privacyReadAt: now, privacyVersion } : {}),
    termsAcceptedAt: now,
    termsVersion,
    ...(safety ? { consentSafetyAt: existing?.consentSafetyAt ?? now } : {}),
    ...(firstTime ? { notifyEmail: true, notifyPush: true } : {}),
  });
}

export async function acceptTerms(userId: string, input: TermsAcceptance) {
  const { privacyVersion, termsVersion } = termsAcceptance.parse(input);

  const existing = await findProfile(userId);
  const now = new Date();
  return updateProfile(userId, {
    termsAcceptedAt: now,
    termsVersion,
    ...(existing?.privacyReadAt ? { privacyReadAt: now, privacyVersion } : {}),
  });
}

export function completeOnboarding(
  userId: string,
  { chapterId, role }: { chapterId: string | null; role: OnboardingRole },
) {
  return transaction(async (tx, emit) => {
    const { count } = await stampOnboarded(userId, tx);
    if (count !== 1) return false;
    await emit({ type: "user.onboarded", userId, chapterId, role });
    return true;
  });
}

export function setPersonalDetails(
  userId: string,
  input: PersonalDetailsInput,
) {
  const { firstName, lastName, birthDate, gender } =
    personalDetailsInput.parse(input);
  return updateProfile(userId, {
    name: `${firstName} ${lastName}`,
    birthDate,
    gender,
  });
}

export async function updateOwnDetails(
  userId: string,
  patch: OwnDetailsPatchInput,
) {
  const { name, birthDate, gender } = ownDetailsPatch.parse(patch);
  return updateProfile(userId, {
    ...(name === undefined ? {} : { name }),
    ...(birthDate === undefined ? {} : { birthDate }),
    ...(gender === undefined ? {} : { gender }),
  });
}

export async function setNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences,
) {
  const { push, email, chatPush, chatEmail, reportPush, reportEmail } =
    notificationPreferencesSchema.parse(prefs);
  return updateProfile(userId, {
    ...(push === undefined ? {} : { notifyPush: push }),
    ...(email === undefined ? {} : { notifyEmail: email }),
    ...(chatPush === undefined ? {} : { notifyChatPush: chatPush }),
    ...(chatEmail === undefined ? {} : { notifyChatEmail: chatEmail }),
    ...(reportPush === undefined ? {} : { notifyReportPush: reportPush }),
    ...(reportEmail === undefined ? {} : { notifyReportEmail: reportEmail }),
  });
}

type SuspensionChange = { userId: string; actorUserId: string };

/**
 * Signs the person out everywhere; better-auth lets nobody suspended back in.
 * Answers whether anything changed, so a second click is not a second event.
 */
export const suspend = ({
  userId,
  actorUserId,
  note,
}: SuspensionChange & { note: string | null }): Promise<boolean> =>
  transaction(async (tx, emit) => {
    const { count } = await setSuspended(userId, { suspended: true, note }, tx);
    if (count === 0) return false;
    await deleteSessionsOf(userId, tx);
    await emit({ type: "account.suspended", userId, actorUserId });
    return true;
  });

export const reinstate = ({
  userId,
  actorUserId,
}: SuspensionChange): Promise<boolean> =>
  transaction(async (tx, emit) => {
    const { count } = await setSuspended(
      userId,
      { suspended: false, note: null },
      tx,
    );
    if (count === 0) return false;
    await emit({ type: "account.reinstated", userId, actorUserId });
    return true;
  });

/** Null when the account is not suspended. The note is for the person. */
export async function getSuspension(userId: string) {
  const row = await findSuspension(userId);
  return row ? { note: row.banReason } : null;
}

export const isSuspended = async (userId: string) =>
  (await findSuspension(userId)) !== null;

export const markManagesOthers = (
  userId: string,
  helperRelationship?: string | null,
) => updateProfile(userId, { managesOthers: true, helperRelationship });

export async function suggestHelperRelationship(
  userId: string,
  value: string | null | undefined,
) {
  if (!value?.trim()) return;
  await fillHelperRelationship(userId, value);
}

export const markPasskeyPrompted = (userId: string) =>
  updateProfile(userId, { passkeyPromptedAt: new Date() });

export const getAccessAccounts = async (userIds: string[]) => {
  const unique = [...new Set(userIds)];
  return unique.length === 0 ? [] : findAccessAccounts(unique);
};
