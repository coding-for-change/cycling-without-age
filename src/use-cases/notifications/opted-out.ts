import type { AnyKind, NotificationSwitch } from "./kinds/types";

const GENERAL = { push: "notifyPush", email: "notifyEmail" } as const;

/**
 * A kind with switches of its own follows those. Otherwise an optional kind
 * follows the general ones, and an essential kind cannot be switched off.
 */
export function optedOut(
  { switches, policy }: Pick<AnyKind, "switches" | "policy">,
  account: Record<NotificationSwitch, boolean>,
  channel: "push" | "email",
) {
  const followed = switches ?? (policy.optional ? GENERAL : null);
  return followed !== null && !account[followed[channel]];
}
