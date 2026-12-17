import { seedRefusal } from "./seed-guard";

describe("seedRefusal", () => {
  it("allows a development database", () => {
    expect(seedRefusal({ NODE_ENV: "development" })).toBeNull();
    expect(seedRefusal({})).toBeNull();
  });

  it("refuses production", () => {
    expect(seedRefusal({ NODE_ENV: "production" })).toMatch(/Refusing/);
  });

  it("allows the translation sandbox, which runs a production build", () => {
    expect(
      seedRefusal({
        NODE_ENV: "production",
        SEED_SANDBOX: "1",
        SENTRY_ENVIRONMENT: "staging",
      }),
    ).toBeNull();
  });

  it("refuses the sandbox switch on the production environment", () => {
    expect(
      seedRefusal({
        NODE_ENV: "production",
        SEED_SANDBOX: "1",
        SENTRY_ENVIRONMENT: "production",
      }),
    ).toMatch(/Refusing/);
  });

  it("refuses the sandbox switch when the environment is not named", () => {
    expect(seedRefusal({ NODE_ENV: "production", SEED_SANDBOX: "1" })).toMatch(
      /Refusing/,
    );
  });

  it("refuses a named environment without the switch", () => {
    expect(
      seedRefusal({ NODE_ENV: "production", SENTRY_ENVIRONMENT: "staging" }),
    ).toMatch(/Refusing/);
  });
});
