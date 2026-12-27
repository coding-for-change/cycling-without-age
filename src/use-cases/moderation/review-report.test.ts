import { chat } from "@/features/chat";
import { moderation } from "@/features/moderation";
import { personProfiles } from "@/features/person-profiles";
import { DomainError, domainCode } from "@/lib/domain-error";
import { reviewReport } from "@/use-cases/moderation/review-report";
import { resolvePerson } from "@/use-cases/person-access";

jest.mock("@/features/chat", () => ({
  chat: { removeMessageAsModerator: jest.fn() },
}));
jest.mock("@/features/moderation", () => ({
  moderation: { getReport: jest.fn(), decide: jest.fn() },
}));
jest.mock("@/features/person-profiles", () => ({
  personProfiles: { clearSharedContent: jest.fn() },
}));
jest.mock("@/use-cases/person-access", () => ({ resolvePerson: jest.fn() }));

const getReport = moderation.getReport as jest.Mock;
const decide = moderation.decide as jest.Mock;
const removeMessage = chat.removeMessageAsModerator as jest.Mock;
const clearProfile = personProfiles.clearSharedContent as jest.Mock;
const resolve = resolvePerson as jest.Mock;

const reach = {
  reviewerId: "user-admin",
  everywhere: false,
  chapterIds: ["berlin"],
  countryChapterIds: [],
};

const found = (over: object = {}) =>
  getReport.mockResolvedValue({
    id: "report-1",
    status: "open",
    kind: "message",
    messageId: "message-1",
    reportedUser: { id: "user-other", name: "Anna" },
    reportedPassenger: null,
    ...over,
  });

const review = (outcome: "kept" | "removed") =>
  reviewReport(reach, { reportId: "report-1", outcome, note: null });
const codeOf = (outcome: "kept" | "removed") =>
  review(outcome).then(() => null, domainCode);

beforeEach(() => {
  jest.resetAllMocks();
  found();
});

it("removes the message before it closes the report", async () => {
  await review("removed");

  expect(removeMessage).toHaveBeenCalledWith("message-1");
  expect(decide).toHaveBeenCalledWith("report-1", {
    outcome: "removed",
    note: null,
    actorUserId: "user-admin",
  });
  expect(removeMessage.mock.invocationCallOrder[0]).toBeLessThan(
    decide.mock.invocationCallOrder[0],
  );
});

it("keeps the report open when the removal fails", async () => {
  removeMessage.mockRejectedValue(new DomainError("contentGone"));

  expect(await codeOf("removed")).toBe("contentGone");
  expect(decide).not.toHaveBeenCalled();
});

it("touches nothing when the content stays", async () => {
  await review("kept");

  expect(removeMessage).not.toHaveBeenCalled();
  expect(clearProfile).not.toHaveBeenCalled();
  expect(decide).toHaveBeenCalled();
});

it("clears the profile a rider has now, also after they got an account", async () => {
  found({
    kind: "person",
    messageId: null,
    reportedPassenger: { id: "rider-1" },
  });
  resolve.mockResolvedValue({ subject: { kind: "user", id: "user-rider" } });

  await review("removed");

  expect(resolve).toHaveBeenCalledWith({ kind: "passenger", id: "rider-1" });
  expect(clearProfile).toHaveBeenCalledWith({ kind: "user", id: "user-rider" });
});

it("never touches the manager's own profile when the rider is gone", async () => {
  found({
    kind: "person",
    messageId: null,
    reportedUser: null,
    reportedPassenger: null,
    manager: { id: "user-carer", name: "Bea" },
  });

  expect(await codeOf("removed")).toBe("contentGone");
  expect(clearProfile).not.toHaveBeenCalled();
  expect(decide).not.toHaveBeenCalled();
});

it("looks the report up within the reviewer's reach", async () => {
  getReport.mockResolvedValue(null);

  expect(await codeOf("removed")).toBe("unknownReport");
  expect(getReport).toHaveBeenCalledWith("report-1", reach);
  expect(removeMessage).not.toHaveBeenCalled();
});

it("removes nothing for a report that is already decided", async () => {
  found({ status: "kept" });

  expect(await codeOf("removed")).toBe("alreadyDecided");
  expect(removeMessage).not.toHaveBeenCalled();
});
