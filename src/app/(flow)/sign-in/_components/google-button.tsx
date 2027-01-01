"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import type { GoogleClientIds } from "@/lib/google";
import { isGoogleSignInAvailable } from "@/lib/native/google-sign-in";
import { Button } from "@/components/ui/button";
import {
  googleSignInMode,
  redirectToGoogle,
  signInWithGoogleInApp,
} from "./sign-in-with-google";
import { useSignInAttempt } from "./use-sign-in-attempt";

const NEVER_CHANGES = () => () => {};

export function GoogleButton({
  clientIds,
  inApp,
  label,
  failed,
}: {
  clientIds: GoogleClientIds;
  inApp: boolean;
  label: string;
  failed: string;
}) {
  const nativeAvailable = useSyncExternalStore(
    NEVER_CHANGES,
    () => isGoogleSignInAvailable(clientIds),
    () => false,
  );
  const mode = googleSignInMode({ inApp, nativeAvailable });
  const { pending, attempt } = useSignInAttempt(failed);

  if (mode === "hidden") return null;

  const signIn =
    mode === "native"
      ? () => signInWithGoogleInApp(clientIds)
      : redirectToGoogle;

  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => attempt(signIn)}
      size="hero"
      className="gap-3 border-line"
    >
      <Image
        src="/Google_Favicon_2025.svg"
        alt=""
        width={20}
        height={20}
        unoptimized
        className="size-5"
      />
      {label}
    </Button>
  );
}
