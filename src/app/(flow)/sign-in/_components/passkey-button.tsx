"use client";

import { useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { haptics } from "@/lib/native/haptics";
import { isNative } from "@/lib/native/platform";
import { signInWithPasskey } from "@/lib/passkey-client";
import { finishSignIn } from "./finish-sign-in";
import { SUSPENDED_CODE, SUSPENDED_HREF } from "./suspended";

const NEVER_CHANGES = () => () => {};
const hasPasskeys = () =>
  isNative() || typeof window.PublicKeyCredential !== "undefined";

export function PasskeyButton({ label }: { label: string }) {
  const available = useSyncExternalStore(
    NEVER_CHANGES,
    hasPasskeys,
    () => false,
  );
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (!available) return null;

  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await signInWithPasskey();

          if (result.error?.code === SUSPENDED_CODE)
            return router.replace(SUSPENDED_HREF);
          if (result.error) return;
          haptics.success();
          await finishSignIn();
        })
      }
      size="hero"
      className="gap-3 border-line"
    >
      <KeyRound
        className="size-5"
        aria-hidden
      />
      {label}
    </Button>
  );
}
