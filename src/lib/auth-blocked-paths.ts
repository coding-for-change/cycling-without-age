const BLOCKED_PREFIXES = ["/admin/", "/organization/"];

/**
 * Both write a fresh session cookie from the cached one without asking whether
 * the session still exists, so an ended session could be kept alive with them.
 */
const BLOCKED_PATHS = ["/update-user", "/email-otp/verify-email"];

export const isBlockedOverHttp = (
  path: string | null | undefined,
  overHttp: boolean,
) =>
  overHttp &&
  typeof path === "string" &&
  (BLOCKED_PATHS.includes(path) ||
    BLOCKED_PREFIXES.some((prefix) => path.startsWith(prefix)));
