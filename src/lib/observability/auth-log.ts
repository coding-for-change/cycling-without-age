import { unstable_rethrow } from "next/navigation";
import { scrubObject, scrubText } from "./errors";
import { logger } from "./logger";

type AuthLogLevel = "debug" | "info" | "warn" | "error";

const isNextSignal = (error: unknown) => {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
};

export function authLog(
  level: AuthLogLevel,
  message: string,
  ...args: unknown[]
) {
  const error = args.find((arg) => arg instanceof Error);
  if (isNextSignal(error)) return;

  const details = args.filter((arg) => arg !== error);

  logger[level](
    {
      source: "better-auth",
      ...(error ? { err: error } : {}),
      ...(details.length > 0 ? { details: scrubObject(details) } : {}),
    },
    scrubText(message) || "better-auth",
  );
}
