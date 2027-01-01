import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

const ESM_PACKAGES = [
  "intl-messageformat",
  "@formatjs",
  "better-auth",
  "@better-auth",
  "@better-fetch",
  "better-call",
  "jose",
  "nanostores",
  "defu",
  "rou3",
  "uncrypto",
  "@noble",
  "kysely",
];

const nextJestConfig = createJestConfig({
  testEnvironment: "node",
  setupFiles: ["<rootDir>/jest.env.ts"],
  // `.claude/worktrees/*` holds sibling git worktrees whose test copies resolve
  // `@/*` back to this src, so their module mocks never apply.
  modulePathIgnorePatterns: [
    "<rootDir>/.next/",
    "<rootDir>/.claude/",
    "<rootDir>/docs/",
  ],
  // SWC rewrites `@/` in imports but not in jest.mock() specifiers.
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
});

const jestConfig = async () => {
  const config = await nextJestConfig();
  return {
    ...config,
    transformIgnorePatterns: [
      `/node_modules/(?!(${ESM_PACKAGES.join("|")})/)`,
      "^.+\\.module\\.(css|sass|scss)$",
    ],
  };
};

export default jestConfig;
