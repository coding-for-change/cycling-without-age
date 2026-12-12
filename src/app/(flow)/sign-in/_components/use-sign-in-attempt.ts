import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { haptics } from "@/lib/native/haptics";
import { clearOfflineCaches } from "@/lib/offline-caches";
import type { SignInOutcome } from "./provider-sign-in";

/**
 * Runs the sign-in behind an Apple or Google button and answers its outcome:
 * signed in moves on to onboarding, a failure shows `failedMessage`. A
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

      if (outcome === "failed") {
        haptics.error();
        toast.error(failedMessage);
      } else if (outcome === "signedIn") {
        haptics.success();
        router.replace("/onboarding");
      }
    });

  return { pending, attempt };
}
