import { prisma } from "@/lib/prisma";
import { profile } from "@/features/profile";

jest.mock("@/lib/prisma", () => {
  const client: Record<string, unknown> = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    session: { deleteMany: jest.fn() },
    event: { create: jest.fn(async () => ({ id: "event-1" })) },
  };
  client.$transaction = jest.fn((run: (tx: unknown) => unknown) => run(client));
  return { prisma: client };
});
jest.mock("@/lib/events/queues", () => ({
  QUEUE: {
    events: "events",
    handlers: "handlers",
    email: "email",
    push: "push",
  },
  queue: () => ({ add: jest.fn(async () => ({})) }),
}));

const db = prisma as unknown as {
  user: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  session: { deleteMany: jest.Mock };
  event: { create: jest.Mock };
};

const USER = "user-pernille";
const CHAPTER = "chapter-muenchen";

const stamped = (count: number) =>
  db.user.updateMany.mockResolvedValue({ count });

beforeEach(() => {
  jest.clearAllMocks();
  stamped(1);
});

describe("suspending an account", () => {
  const change = { userId: USER, actorUserId: "user-admin" };

  it("shuts it, ends every session and announces it without the note", async () => {
    await expect(
      profile.suspend({ ...change, note: "Please write to us." }),
    ).resolves.toBe(true);

    expect(db.user.updateMany.mock.calls[0][0].data).toEqual({
      banned: true,
      banReason: "Please write to us.",
      banExpires: null,
    });
    expect(db.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: USER },
    });
    const event = db.event.create.mock.calls[0][0].data;
    expect(event.type).toBe("account.suspended");
    expect(JSON.stringify(event)).not.toContain("write to us");
  });

  it("forgets the note when it is taken back", async () => {
    await expect(profile.reinstate(change)).resolves.toBe(true);
    expect(db.user.updateMany.mock.calls[0][0]).toEqual({
      where: { id: USER, banned: true },
      data: { banned: false, banReason: null, banExpires: null },
    });
  });

  it("announces nothing when nothing changes", async () => {
    stamped(0);
    await expect(profile.suspend({ ...change, note: null })).resolves.toBe(
      false,
    );
    await expect(profile.reinstate(change)).resolves.toBe(false);
    expect(db.event.create).not.toHaveBeenCalled();
    expect(db.session.deleteMany).not.toHaveBeenCalled();
  });

  it("knows who is suspended, and why", async () => {
    db.user.findFirst.mockResolvedValue({ banReason: "Spam" });
    expect(await profile.getSuspension(USER)).toEqual({ note: "Spam" });
    db.user.findFirst.mockResolvedValue(null);
    expect(await profile.isSuspended(USER)).toBe(false);
  });
});

describe("completeOnboarding", () => {
  it("stamps the account and announces the welcome once", async () => {
    await expect(
      profile.completeOnboarding(USER, { chapterId: CHAPTER, role: "pilot" }),
    ).resolves.toBe(true);

    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { id: USER, onboardedAt: null },
      data: { onboardedAt: expect.any(Date) },
    });
    expect(db.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: "user.onboarded",
          chapterId: CHAPTER,
          payload: expect.objectContaining({ userId: USER, role: "pilot" }),
        }),
      }),
    );
  });

  it("stays silent when the account was already onboarded", async () => {
    stamped(0);

    await expect(
      profile.completeOnboarding(USER, { chapterId: CHAPTER, role: "pilot" }),
    ).resolves.toBe(false);
    expect(db.event.create).not.toHaveBeenCalled();
  });

  it("announces a welcome with no chapter behind it", async () => {
    await profile.completeOnboarding(USER, {
      chapterId: null,
      role: "passenger",
    });

    expect(db.event.create.mock.calls[0][0].data).toMatchObject({
      chapterId: null,
      payload: expect.objectContaining({ role: "passenger" }),
    });
  });
});

describe("recordConsent", () => {
  it("records the privacy notice version and turns the service notifications on", async () => {
    db.user.findUnique.mockResolvedValue({ privacyReadAt: null });

    await profile.recordConsent(USER, {
      safety: true,
      privacyVersion: "1.0",
      termsVersion: "1.0",
    });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: USER },
      data: {
        privacyReadAt: expect.any(Date),
        privacyVersion: "1.0",
        termsAcceptedAt: expect.any(Date),
        termsVersion: "1.0",
        consentSafetyAt: expect.any(Date),
        notifyEmail: true,
        notifyPush: true,
      },
    });
  });

  it("leaves the safety agreement unset when it was not given", async () => {
    db.user.findUnique.mockResolvedValue({ privacyReadAt: null });

    await profile.recordConsent(USER, {
      safety: false,
      privacyVersion: "1.0",
      termsVersion: "1.0",
    });

    expect(db.user.update.mock.calls[0][0].data).not.toHaveProperty(
      "consentSafetyAt",
    );
  });

  it("keeps the first acknowledgement and the notification choices on a repeat", async () => {
    db.user.findUnique.mockResolvedValue({
      privacyReadAt: new Date("2026-10-01"),
      consentSafetyAt: new Date("2026-10-01"),
    });

    await profile.recordConsent(USER, {
      safety: true,
      privacyVersion: "1.1",
      termsVersion: "1.1",
    });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: USER },
      data: {
        termsAcceptedAt: expect.any(Date),
        termsVersion: "1.1",
        consentSafetyAt: new Date("2026-10-01"),
      },
    });
  });
});

describe("acceptTerms", () => {
  it("records the accepted edition and the privacy notice read with it", async () => {
    db.user.findUnique.mockResolvedValue({
      privacyReadAt: new Date("2026-01-01"),
    });

    await profile.acceptTerms(USER, {
      termsVersion: "2.0",
      privacyVersion: "1.1",
    });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: USER },
      data: {
        termsAcceptedAt: expect.any(Date),
        termsVersion: "2.0",
        privacyReadAt: expect.any(Date),
        privacyVersion: "1.1",
      },
    });
    const { data } = db.user.update.mock.calls[0][0];
    expect(data.privacyReadAt).toEqual(data.termsAcceptedAt);
  });

  it("leaves the consent step to the consent step", async () => {
    db.user.findUnique.mockResolvedValue({ privacyReadAt: null });

    await profile.acceptTerms(USER, {
      termsVersion: "1.0",
      privacyVersion: "1.0",
    });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: USER },
      data: { termsAcceptedAt: expect.any(Date), termsVersion: "1.0" },
    });
  });

  it("refuses an empty version", async () => {
    await expect(
      profile.acceptTerms(USER, { termsVersion: "", privacyVersion: "1.0" }),
    ).rejects.toThrow();
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("updateOwnDetails", () => {
  const data = () => db.user.update.mock.calls[0][0].data;

  it("writes only the field that was edited", async () => {
    await profile.updateOwnDetails(USER, { name: "Pernille Holm" });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: USER },
      data: { name: "Pernille Holm" },
    });
  });

  it("trims the name it is given", async () => {
    await profile.updateOwnDetails(USER, { name: "  Pernille Holm  " });

    expect(data()).toEqual({ name: "Pernille Holm" });
  });

  it("keeps the fields that were not sent out of the write", async () => {
    await profile.updateOwnDetails(USER, { gender: "female" });

    expect(data()).toEqual({ gender: "female" });
  });

  it("coerces an ISO date string into a Date", async () => {
    await profile.updateOwnDetails(USER, { birthDate: "1948-04-02" });

    expect(data().birthDate).toEqual(new Date("1948-04-02"));
  });

  it("refuses a patch with nothing in it", async () => {
    await expect(profile.updateOwnDetails(USER, {})).rejects.toThrow();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("refuses a birth date outside the plausible range", async () => {
    await expect(
      profile.updateOwnDetails(USER, { birthDate: "1899-04-02" }),
    ).rejects.toThrow();
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("setNotificationPreferences", () => {
  it("writes both switches when both are sent", async () => {
    await profile.setNotificationPreferences(USER, {
      push: true,
      email: false,
    });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: USER },
      data: { notifyPush: true, notifyEmail: false },
    });
  });

  it("leaves the untouched switch alone", async () => {
    await profile.setNotificationPreferences(USER, { email: true });

    expect(db.user.update.mock.calls[0][0].data).toEqual({ notifyEmail: true });
  });

  it("writes the two message switches on their own columns", async () => {
    await profile.setNotificationPreferences(USER, {
      chatPush: false,
      chatEmail: true,
      reportPush: false,
      reportEmail: true,
    });

    expect(db.user.update.mock.calls[0][0].data).toEqual({
      notifyChatPush: false,
      notifyChatEmail: true,
      notifyReportPush: false,
      notifyReportEmail: true,
    });
  });

  it("refuses an empty preference patch", async () => {
    await expect(
      profile.setNotificationPreferences(USER, {}),
    ).rejects.toThrow();
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("getProfiles", () => {
  it("asks for each account once", async () => {
    db.user.findMany.mockResolvedValue([]);

    await profile.getProfiles(["user-anna", "user-bo", "user-anna"]);

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["user-anna", "user-bo"] } },
      }),
    );
  });

  it("reads nothing for an empty list", async () => {
    await expect(profile.getProfiles([])).resolves.toEqual([]);
    expect(db.user.findMany).not.toHaveBeenCalled();
  });
});

describe("getUserIdByPhone", () => {
  it("answers with the account behind an E.164 number", async () => {
    db.user.findFirst.mockResolvedValue({ id: USER });

    await expect(profile.getUserIdByPhone("+4915112345678")).resolves.toBe(
      USER,
    );
    expect(db.user.findFirst).toHaveBeenCalledWith({
      where: { phoneNumber: "+4915112345678" },
      select: { id: true },
    });
  });

  it("answers with null when nobody uses it", async () => {
    db.user.findFirst.mockResolvedValue(null);

    await expect(
      profile.getUserIdByPhone("+4915112345678"),
    ).resolves.toBeNull();
  });
});
