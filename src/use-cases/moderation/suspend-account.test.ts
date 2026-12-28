import { membership } from "@/features/membership";
import { notifications } from "@/features/notifications";
import { profile } from "@/features/profile";
import type { AdminScope } from "@/lib/access";
import { activity } from "@/lib/activity";
import { domainCode } from "@/lib/domain-error";
import { publishToUsers } from "@/lib/realtime";
import {
  mayReinstate,
  maySuspend,
  reinstateAccount,
  suspendAccount,
} from "@/use-cases/moderation/suspend-account";
import { runsSomething } from "@/use-cases/runs-something";

jest.mock("@/features/profile", () => ({
  profile: { suspend: jest.fn(), reinstate: jest.fn() },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembershipsOfUser: jest.fn() },
}));
jest.mock("@/features/notifications", () => ({
  notifications: { forgetDevicesOf: jest.fn() },
}));
jest.mock("@/lib/activity", () => ({ activity: { recordMany: jest.fn() } }));
jest.mock("@/lib/realtime", () => ({ publishToUsers: jest.fn() }));
jest.mock("@/use-cases/runs-something", () => ({ runsSomething: jest.fn() }));

const suspend = profile.suspend as jest.Mock;
const reinstate = profile.reinstate as jest.Mock;
const recordMany = activity.recordMany as jest.Mock;
const forgetDevices = notifications.forgetDevicesOf as jest.Mock;

const admin = (over: Partial<AdminScope> = {}) => ({
  userId: "admin",
  scope: {
    global: false,
    chapters: [{ id: "berlin" }, { id: "munich" }],
    ...over,
  } as AdminScope,
});
const memberOf = (...chapterIds: string[]) =>
  (membership.listMembershipsOfUser as jest.Mock).mockResolvedValue(
    chapterIds.map((chapterId) => ({ chapterId, roles: ["pilot"] })),
  );

beforeEach(() => {
  jest.resetAllMocks();
  memberOf("berlin");
  (runsSomething as jest.Mock).mockResolvedValue(false);
  suspend.mockResolvedValue(true);
  reinstate.mockResolvedValue(true);
});

describe("who may suspend whom", () => {
  it("is an admin of every chapter the person is in", async () => {
    expect(await maySuspend(admin(), "person")).toBe(true);
    memberOf("berlin", "munich");
    expect(await maySuspend(admin(), "person")).toBe(true);
  });

  it("is nobody who runs only some of the person's chapters", async () => {
    memberOf("berlin", "hamburg");
    expect(await maySuspend(admin(), "person")).toBe(false);
  });

  it("is only a superadmin for someone without a chapter", async () => {
    memberOf();
    expect(await maySuspend(admin(), "person")).toBe(false);
    expect(await maySuspend(admin({ global: true }), "person")).toBe(true);
  });

  it("is never oneself, and nobody suspends an admin", async () => {
    expect(await maySuspend(admin({ global: true }), "admin")).toBe(false);
    (runsSomething as jest.Mock).mockResolvedValue(true);
    expect(await maySuspend(admin({ global: true }), "person")).toBe(false);
  });
});

it("lets a suspension be taken back also from someone made admin since", async () => {
  (runsSomething as jest.Mock).mockResolvedValue(true);
  expect(await mayReinstate(admin(), "person")).toBe(true);
  expect(await mayReinstate(admin(), "admin")).toBe(false);
  memberOf("hamburg");
  expect(await mayReinstate(admin(), "person")).toBe(false);
});

describe("suspending", () => {
  const input = { userId: "person", note: "Please write to us." };

  it("shuts the account, silences its phones and notes it in each chapter", async () => {
    memberOf("berlin", "munich");
    await suspendAccount(admin(), input);

    expect(suspend).toHaveBeenCalledWith({ ...input, actorUserId: "admin" });
    expect(forgetDevices).toHaveBeenCalledWith("person");
    expect(publishToUsers).toHaveBeenCalledWith(["person"], {
      type: "session.ended",
    });
    expect(recordMany).toHaveBeenCalledWith([
      expect.objectContaining({
        type: "accountSuspended",
        chapterId: "berlin",
      }),
      expect.objectContaining({
        type: "accountSuspended",
        chapterId: "munich",
      }),
    ]);
    expect(JSON.stringify(recordMany.mock.calls)).not.toContain("write to us");
  });

  it("writes no second line, but finishes what a failed try left", async () => {
    suspend.mockResolvedValue(false);
    await suspendAccount(admin(), input);
    expect(recordMany).not.toHaveBeenCalled();
    expect(forgetDevices).toHaveBeenCalledWith("person");
  });

  it("refuses, and reads as missing, without the right to", async () => {
    memberOf("hamburg");
    const code = (run: Promise<unknown>) => run.then(() => null, domainCode);

    expect(await code(suspendAccount(admin(), input))).toBe("unknownPerson");
    expect(await code(reinstateAccount(admin(), "person"))).toBe(
      "unknownPerson",
    );
    expect(suspend).not.toHaveBeenCalled();
    expect(reinstate).not.toHaveBeenCalled();
  });

  it("can be taken back", async () => {
    await reinstateAccount(admin(), "person");
    expect(reinstate).toHaveBeenCalledWith({
      userId: "person",
      actorUserId: "admin",
    });
    expect(recordMany).toHaveBeenCalledWith([
      expect.objectContaining({ type: "accountReinstated" }),
    ]);
  });
});
