import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { haptics } from "@/lib/native/haptics";
import { clearOfflineCaches } from "@/lib/offline-caches";
import { finishSignIn } from "./finish-sign-in";
import type { SignInOutcome } from "./provider-sign-in";
import { SUSPENDED_HREF } from "./suspended";

/**
 * Runs the sign-in behind an Apple or Google button and answers its outcome:
 * signed in moves on to onboarding, a failure shows `failedMessage`, and a
 * suspended account is told so on the sign-in page. A
 * redirect leaves the page and a dismissed sheet needs no answer. A sign-in
 * that throws, for example without network, counts as failed: inside a
 * transition the error would otherwise replace the page with the error screen.
 */
export function useSignInAttempt(failedMessage: string) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const attempt = (signIn: () => Promise<SignInOutcome>) =>
    startTransition(async () => {
      await clearOfflineCaches().catch(() => {});
      const outcome = await signIn().catch((): SignInOutcome => "failed");

      if (outcome === "suspended") router.replace(SUSPENDED_HREF);
      else if (outcome === "failed") {
        haptics.error();
        toast.error(failedMessage);
      } else if (outcome === "signedIn") {
        haptics.success();
        await finishSignIn();
      }
    });

  return { pending, attempt };
}
