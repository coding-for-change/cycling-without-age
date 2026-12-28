import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { setTag, setUser } from "@sentry/nextjs";
import { auth } from "@/lib/auth";
import { chapters } from "@/features/chapters";
import { admins } from "@/features/admins";
import { profile } from "@/features/profile";
import {
  allowsAdmin,
  availablePerspectives,
  getHighestRole as highestRole,
  hasAnyAdminScope,
  hasChapterRole,
  isChapterAdmin,
  isCountryAdmin,
  isSuperAdmin,
  resolveAdminScope,
} from "@/lib/access";
import { accessTag, ADMIN_SCOPES_TAG, passkeysTag } from "@/lib/cache-tags";
import { isTranslatorMode } from "@/lib/i18n/translator-mode";
import { HOME_BY_ROLE, NEXT_COOKIE, safeNextPath } from "@/lib/redirects";
import type { MemberPerspective } from "@/lib/redirects";
import type {
  Access,
  AdminAuthority,
  AdminScope,
  ChapterRole,
  FileReadRule,
  HighestRole,
  Perspective,
} from "@/lib/access";

export type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

async function isSuspended(userId: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 300 });
  cacheTag(accessTag(userId));
  return profile.isSuspended(userId);
}

/**
 * Suspending ends every session, but better-auth trusts its cookie for minutes
 * more. Asking here shuts a suspended person out of every page and action.
 */
export const getSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || (await isSuspended(session.user.id))) return null;

  setUser({ id: session.user.id });
  setTag("role", highestRole(session.access) ?? "none");
  return session;
});

/** The destination parked by `proxy.ts`, spent by `resolveDestination`. */
export const readNextPath = async () =>
  safeNextPath((await cookies()).get(NEXT_COOKIE)?.value);

/** `x-pathname` is stamped by `proxy.ts`; Next 16 has no other way to ask. */
const currentPath = async () =>
  safeNextPath((await headers()).get("x-pathname"));

export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    const from = await currentPath();
    redirect(from ? `/sign-in?next=${encodeURIComponent(from)}` : "/sign-in");
  }
  return session;
}

function deny(): never {
  forbidden();
}

async function passkeyCount(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(passkeysTag(userId));
  return profile.countPasskeys(userId);
}

async function adminScopeRows() {
  "use cache";
  cacheLife("hours");
  cacheTag(ADMIN_SCOPES_TAG);
  const [countries, allChapters] = await Promise.all([
    chapters.listCountryScopes(),
    chapters.listChapterScopes(),
  ]);
  return {
    countries: countries.map(({ id, code, name }) => ({ id, code, name })),
    chapters: allChapters.map(({ id, slug, name, countryId }) => ({
      id,
      slug,
      name,
      countryId,
    })),
  };
}

const ensureAdminPasskey = cache(async (userId: string) => {
  if (isTranslatorMode()) return;
  if ((await passkeyCount(userId)) > 0) return;

  const from = (await currentPath()) ?? "/admin";
  redirect(`/onboarding/passkey?required=1&next=${encodeURIComponent(from)}`);
});

export async function requireSuperAdmin() {
  const session = await requireAuth();
  if (!isSuperAdmin(session.access)) deny();
  await ensureAdminPasskey(session.user.id);
  return session;
}

export const STEP_UP_WINDOW_MS = 5 * 60 * 1000;

export async function hasFreshPasskey(session: Session) {
  if (isTranslatorMode()) return true;
  const verifiedAt = await profile.sessionPasskeyVerifiedAt(session.session.id);
  return (
    verifiedAt !== null &&
    Date.now() - verifiedAt.getTime() <= STEP_UP_WINDOW_MS
  );
}

export async function requireSuperAdminStepUp() {
  const session = await requireSuperAdmin();
  if (!(await admins.isSuperadmin(session.user.id))) deny();
  return { session, fresh: await hasFreshPasskey(session) };
}

export async function refreshSessionCookie() {
  await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
}

export async function requireCountryAdmin(countryId: string) {
  const session = await requireAuth();
  if (!isCountryAdmin(session.access, countryId)) deny();
  await ensureAdminPasskey(session.user.id);
  return session;
}

export async function requireChapterAdmin(chapterId: string) {
  const session = await requireAuth();
  const access = session.access;
  if (!hasChapterRole(access, chapterId, "admin")) {
    const countryId = await chapters.getChapterCountryId(chapterId);
    if (!isChapterAdmin(access, chapterId, countryId)) deny();
  }
  await ensureAdminPasskey(session.user.id);
  return session;
}

export async function requireCountryAdminOfChapter(chapterId: string) {
  const session = await requireAuth();
  const countryId = await chapters.getChapterCountryId(chapterId);
  if (!countryId || !isCountryAdmin(session.access, countryId)) deny();
  await ensureAdminPasskey(session.user.id);
  return session;
}

export async function requireAdminOf(authority: AdminAuthority) {
  const session = await requireAuth();
  if (!allowsAdmin(session.access, authority)) deny();
  await ensureAdminPasskey(session.user.id);
  return session;
}

export type CatalogueOwner =
  | { scope: "global" }
  | { scope: "country"; countryId: string }
  | { scope: "chapter"; chapterId: string };

export const requireCatalogueOwner = (owner: CatalogueOwner) =>
  owner.scope === "global"
    ? requireSuperAdmin()
    : owner.scope === "country"
      ? requireCountryAdmin(owner.countryId)
      : requireChapterAdmin(owner.chapterId);

export async function requireChapterRole(chapterId: string, role: ChapterRole) {
  const session = await requireAuth();
  if (hasChapterRole(session.access, chapterId, role)) return session;
  return requireChapterAdmin(chapterId);
}

export const requireAdminScope = cache(
  async (): Promise<{ session: Session; scope: AdminScope }> => {
    const session = await requireAuth();
    if (!hasAnyAdminScope(session.access)) redirect(homeOf(session));
    await ensureAdminPasskey(session.user.id);

    // ponytail: full country + chapter scan on every admin request, deduped per
    // request by `cache`. Fine at three chapters; at three hundred, resolve only
    // the scope's own rows (`listChapters(countryId)` per administered country
    // plus the directly-administered ids).
    const rows = await adminScopeRows();

    return {
      session,
      scope: resolveAdminScope(session.access, rows.countries, rows.chapters),
    };
  },
);

export function canReadFile(
  session: { user: { id: string }; access: Access },
  rule: FileReadRule,
): boolean {
  switch (rule.kind) {
    case "anyone":
      return true;
    case "uploader":
      return rule.userId === session.user.id;
    case "members":
      return (
        rule.chapterIds.some((chapterId) =>
          rule.roles.some((role) =>
            hasChapterRole(session.access, chapterId, role),
          ),
        ) || allowsAdmin(session.access, rule.admins)
      );
    case "reporterOrAdmins":
      return (
        rule.reporterId === session.user.id ||
        allowsAdmin(session.access, rule.admins)
      );
  }
}

export function getHighestRole(session: { access: Access }): HighestRole {
  return highestRole(session.access);
}

export function homeOf(session: { access: Access }): string {
  const role = getHighestRole(session);
  return role ? HOME_BY_ROLE[role] : "/onboarding";
}

export function redirectIfElsewhere(
  session: { access: Access },
  perspective: Perspective,
): void {
  const available = availablePerspectives(session.access);
  if (available.includes(perspective) || available.length === 0) return;
  redirect(homeOf(session));
}

export async function requirePerspective(perspective: Perspective) {
  const session = await requireAuth();
  redirectIfElsewhere(session, perspective);
  return session;
}

export async function perspectiveViewerSession(
  perspective: MemberPerspective,
): Promise<Session | null> {
  if (perspective === "pilot") return requirePerspective("pilot");

  const session = await getSession();
  if (session) redirectIfElsewhere(session, "passenger");
  return session;
}
