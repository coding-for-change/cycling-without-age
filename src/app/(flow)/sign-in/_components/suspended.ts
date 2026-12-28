/** What better-auth answers, or appends to the address, for a suspended account. */
export const SUSPENDED_CODE = "BANNED_USER";

/** Every way of signing in ends here, where the page says what happened. */
export const SUSPENDED_HREF = `/sign-in?error=${SUSPENDED_CODE}`;
