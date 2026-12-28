import { optedOut } from "@/use-cases/notifications/opted-out";

const ALL_ON = {
  notifyPush: true,
  notifyEmail: true,
  notifyReportPush: true,
  notifyReportEmail: true,
};
const ALL_OFF = {
  notifyPush: false,
  notifyEmail: false,
  notifyReportPush: false,
  notifyReportEmail: false,
};

const kind = (optional: boolean) => ({
  policy: { push: true, email: "always" as const, optional },
});
const report = {
  ...kind(false),
  switches: {
    push: "notifyReportPush" as const,
    email: "notifyReportEmail" as const,
  },
};

it("never drops an essential kind", () => {
  expect(optedOut(kind(false), ALL_OFF, "push")).toBe(false);
  expect(optedOut(kind(false), ALL_OFF, "email")).toBe(false);
});

it("lets the general switches decide about an optional kind", () => {
  expect(optedOut(kind(true), ALL_ON, "push")).toBe(false);
  expect(optedOut(kind(true), { ...ALL_ON, notifyEmail: false }, "email")).toBe(
    true,
  );
});

it("lets a kind's own switches decide alone, one channel at a time", () => {
  const account = { ...ALL_OFF, notifyReportEmail: true };
  expect(optedOut(report, account, "email")).toBe(false);
  expect(optedOut(report, account, "push")).toBe(true);
});
