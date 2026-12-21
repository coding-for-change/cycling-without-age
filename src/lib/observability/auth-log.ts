import { scrubObject, scrubText } from "./errors";
import { logger } from "./logger";

type AuthLogLevel = "debug" | "info" | "warn" | "error";

export function authLog(
  level: AuthLogLevel,
  message: string,
  ...args: unknown[]
) {
  const error = args.find((arg) => arg instanceof Error);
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
