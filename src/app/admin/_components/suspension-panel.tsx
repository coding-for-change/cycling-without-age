import { profile } from "@/features/profile";
import { requireAdminScope } from "@/lib/auth-guards";
import { getDictionary, getLocale } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import {
  mayReinstate,
  maySuspend,
} from "@/use-cases/moderation/suspend-account";
import { SidePanel } from "./side-panel";
import { ReinstateButton, SuspendButton } from "./suspension-buttons";
import { TimelineBubble } from "./timeline";

/**
 * Says that an account is suspended, and lets an admin who may take it back.
 * Suspending starts at a report, so only that page passes `offer`.
 */
export async function SuspensionPanel({
  person,
  offer = false,
}: {
  person: { id: string; name: string };
  offer?: boolean;
}) {
  const [{ session, scope }, suspension, dict, language] = await Promise.all([
    requireAdminScope(),
    profile.getSuspension(person.id),
    getDictionary(),
    getLocale(),
  ]);
  if (!suspension && !offer) return null;

  const admin = { userId: session.user.id, scope };
  const allowed = suspension
    ? await mayReinstate(admin, person.id)
    : await maySuspend(admin, person.id);
  if (!suspension && !allowed) return null;

  const strings = dict.admin.suspension;
  const errors = { ...dict.common.errors, ...strings.errors };
  const say = (template: string) =>
    formatMessage(template, { name: person.name }, language);

  return (
    <SidePanel title={strings.title}>
      {suspension ? (
        <div className="grid gap-2">
          <p className="text-2sm">{say(strings.active)}</p>
          {allowed && suspension.note ? (
            <TimelineBubble>{suspension.note}</TimelineBubble>
          ) : null}
          {allowed ? (
            <ReinstateButton
              userId={person.id}
              labels={{ ...strings.reinstate, errors }}
            />
          ) : null}
        </div>
      ) : (
        <SuspendButton
          userId={person.id}
          labels={{
            ...strings.suspend,
            title: say(strings.suspend.title),
            body: say(strings.suspend.body),
            note: say(strings.suspend.note),
          }}
          errors={errors}
        />
      )}
    </SidePanel>
  );
}
