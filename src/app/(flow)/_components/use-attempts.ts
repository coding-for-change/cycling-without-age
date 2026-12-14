"use client";

import { useEffect, useState } from "react";
import { createAttempts } from "./attempts";

/**
 * Returns `beginAttempt`, which hands out an AbortSignal for one request.
 * Leaving the step aborts it, so a reply that arrives after the person
 * pressed Back can no longer navigate them forward again. Check
 * `signal.aborted` after every await before touching the UI or the router.
 */
export function useAttempts() {
  const [attempts] = useState(createAttempts);
  useEffect(() => attempts.cancel, [attempts]);
  return attempts.begin;
}
