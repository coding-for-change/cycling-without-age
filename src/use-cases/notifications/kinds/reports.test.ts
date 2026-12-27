import { getEmailStrings } from "@/emails/strings";
import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import { moderation } from "@/features/moderation";
import { logger } from "@/lib/observability/logger";
import {
  reportDecided,
  reportSubmitted,
} from "@/use-cases/notifications/kinds/reports";

jest.mock("@/features/admins", () => ({
  admins: { listSuperadmins: jest.fn() },
}));
jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapter: jest.fn(),
    getChapterCountryId: jest.fn(),
    listCountryAdmins: jest.fn(),
  },
}));
jest.mock("@/features/fleet", () => ({ fleet: {} }));
jest.mock("@/features/membership", () => ({
  membership: { listChapterAdmins: jest.fn() },
}));
jest.mock("@/features/moderation", () => ({
  moderation: { getReportRouting: jest.fn(), getDecisionNote: jest.fn() },
}));
jest.mock("@/features/profile", () => ({ profile: {} }));

const routing = moderation.getReportRouting as jest.Mock;
const decisionNote = moderation.getDecisionNote as jest.Mock;
const chapterAdmins = membership.listChapterAdmins as jest.Mock;
const countryAdmins = chapters.listCountryAdmins as jest.Mock;
const superadmins = admins.listSuperadmins as jest.Mock;

const ids = (...userIds: string[]) => userIds.map((userId) => ({ userId }));

const report = (over: object = {}) =>
  routing.mockResolvedValue({
    status: "open",
    kind: "message",
    reason: "spam",
    chapterId: "berlin",
    aboutAdmin: false,
    reporterUserId: "reporter",
    managerUserId: null,
    answerableUserId: "reported",
    involvedUserIds: ["reporter", "reported", null, null],
    ...over,
  });

const reviewers = () =>
  reportSubmitted.recipients({
    type: "report.submitted",
    reportId: "report-1",
    chapterId: "berlin",
    actorUserId: "reporter",
  });

beforeEach(() => {
  jest.resetAllMocks();
  (chapters.getChapterCountryId as jest.Mock).mockResolvedValue("de");
  chapterAdmins.mockResolvedValue(ids("chapter-admin"));
  countryAdmins.mockResolvedValue(ids("country-admin"));
  superadmins.mockResolvedValue(ids("superadmin"));
  report();
});

describe("who is asked to look at a report", () => {
  it("is the chapter's admins", async () => {
    expect(await reviewers()).toEqual(["chapter-admin"]);
  });

  it("starts at the country for a report about an admin", async () => {
    report({ aboutAdmin: true });
    expect(await reviewers()).toEqual(["country-admin"]);
  });

  it("is never someone involved in it", async () => {
    chapterAdmins.mockResolvedValue(ids("reporter", "reported"));
    expect(await reviewers()).toEqual(["country-admin"]);
  });

  it("falls back to the superadmins when nobody else is there", async () => {
    chapterAdmins.mockResolvedValue([]);
    countryAdmins.mockResolvedValue([]);
    expect(await reviewers()).toEqual(["superadmin"]);

    report({ chapterId: null });
    expect(await reviewers()).toEqual(["superadmin"]);
  });

  it("is nobody once the report is decided or gone", async () => {
    report({ status: "kept" });
    expect(await reviewers()).toEqual([]);
    routing.mockResolvedValue(null);
    expect(await reviewers()).toEqual([]);
  });

  it("leaves a trace in the logs when nobody is left to ask", async () => {
    const warn = jest.spyOn(logger, "warn").mockImplementation();
    report({ chapterId: null });
    superadmins.mockResolvedValue(ids("reporter"));

    expect(await reviewers()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ report_id: "report-1" }),
      expect.any(String),
    );
  });
});

it("lets an admin silence new reports, but nobody the outcome of one", () => {
  expect(reportSubmitted.switches).toEqual({
    push: "notifyReportPush",
    email: "notifyReportEmail",
  });
  expect(reportDecided.switches).toBeUndefined();
});

describe("who hears about a decision", () => {
  const decided = (outcome: "kept" | "removed") => ({
    type: "report.decided" as const,
    reportId: "report-1",
    outcome,
    chapterId: "berlin",
    actorUserId: "chapter-admin",
    tellReporter: true,
    tellReported: outcome === "removed",
  });

  it("is the reporter alone when nothing was removed", async () => {
    expect(await reportDecided.recipients(decided("kept"))).toEqual([
      { userId: "reporter", audience: "reporter" },
    ]);
  });

  it("is also the person whose content was removed", async () => {
    expect(await reportDecided.recipients(decided("removed"))).toEqual([
      { userId: "reported", audience: "reported" },
      { userId: "reporter", audience: "reporter" },
    ]);
  });

  it("is whoever looks after the profile, about a profile they look after", async () => {
    report({
      kind: "person",
      managerUserId: "carer",
      answerableUserId: "carer",
    });
    const event = decided("removed");

    expect((await reportDecided.recipients(event))[0]).toEqual({
      userId: "carer",
      audience: "reported",
    });
    expect((await reportDecided.params(event)).content).toBe("managedProfile");
  });

  it("gives the admin's note only to the person it was written for", async () => {
    decisionNote.mockResolvedValue("Please stay friendly.");
    const params = await reportDecided.params(decided("removed"));
    const read = async (audience: "reporter" | "reported") =>
      reportDecided.message(
        await reportDecided.hydrate!({ ...params, audience }),
        getEmailStrings("en"),
        "en",
      );

    expect((await read("reported")).note?.text).toBe("Please stay friendly.");
    expect(JSON.stringify(await read("reporter"))).not.toContain("friendly");
    expect(JSON.stringify(params)).not.toMatch(/friendly|"reporter"/);
  });
});
