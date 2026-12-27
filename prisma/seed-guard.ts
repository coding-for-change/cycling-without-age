type SeedEnv = {
  NODE_ENV?: string;
  SEED_SANDBOX?: string;
  SENTRY_ENVIRONMENT?: string;
};

export function seedRefusal(env: SeedEnv): string | null {
  if (env.NODE_ENV !== "production") return null;
  const sandbox =
    env.SEED_SANDBOX === "1" &&
    Boolean(env.SENTRY_ENVIRONMENT) &&
    env.SENTRY_ENVIRONMENT !== "production";
  return sandbox ? null : "Refusing to seed: NODE_ENV=production";
}
