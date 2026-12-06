// Chapters are better-auth organizations, but the app reaches them only
// through membership and the chapters feature. Over HTTP the plugin would let
// any member read the whole roster with emails (list-members,
// get-full-organization) or leave behind membership's back, so all of it stays
// shut and only the server calls it through auth.api.
const BLOCKED_PREFIXES = ["/admin/", "/organization/"];

export const isBlockedOverHttp = (
  path: string | null | undefined,
  overHttp: boolean,
) =>
  overHttp &&
  typeof path === "string" &&
  BLOCKED_PREFIXES.some((prefix) => path.startsWith(prefix));
