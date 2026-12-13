import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { parseRoles } from "@/lib/access";
import type { Access } from "@/lib/access";
import {
  createGroupChat,
  listGroupCandidates,
} from "@/use-cases/chat/create-group-chat";

jest.mock("@/features/admins", () => ({
  admins: { superadminsAmong: jest.fn() },
}));
jest.mock("@/features/chapters", () => ({
  chapters: { getChapterCountryId: jest.fn(), listCountryAdmins: jest.fn() },
}));
jest.mock("@/features/chat", () => ({
  GROUP_MAX_MEMBERS: 1000,
  chat: { createGroup: jest.fn() },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembersOfChapters: jest.fn(), getMembersRoles: jest.fn() },
}));

const getChapterCountryId = chapters.getChapterCountryId as jest.Mock;
const listCountryAdmins = chapters.listCountryAdmins as jest.Mock;
const superadminsAmong = admins.superadminsAmong as jest.Mock;
const createGroup = chat.createGroup as jest.Mock;
const listMembersOfChapters = membership.listMembersOfChapters as jest.Mock;
const getMembersRoles = membership.getMembersRoles as jest.Mock;

const VIEWER = "user-bo";
const MUENCHEN = "chapter-muenchen";
const SESSION: Access = { role: null, countryAdminOf: [], memberships: [] };

type Row = { userId: string; role: string; name?: string };
let chapterRows: Row[] = [];

const inChapter = (...rows: Row[]) => {
  chapterRows = rows;
};

beforeEach(() => {
  jest.clearAllMocks();
  getChapterCountryId.mockResolvedValue("country-de");
  listCountryAdmins.mockResolvedValue([]);
  superadminsAmong.mockResolvedValue(new Set());
  inChapter(
    { userId: VIEWER, role: "pilot" },
    { userId: "user-anna", role: "passenger" },
    { userId: "user-cara", role: "passenger" },
  );
  listMembersOfChapters.mockImplementation(async () =>
    chapterRows.map((row) => ({
      userId: row.userId,
      organizationId: MUENCHEN,
      role: row.role,
      user: {
        name: row.name ?? row.userId,
        email: `${row.userId}@example.org`,
      },
    })),
  );
  getMembersRoles.mockImplementation(
    async (ids: string[]) =>
      new Map(
        chapterRows
          .filter((row) => ids.includes(row.userId))
          .map((row) => [row.userId, parseRoles(row.role)]),
      ),
  );
  createGroup.mockResolvedValue({ id: "conv-1" });
});

const create = (
  memberUserIds = ["user-anna", "user-cara"],
  announcementOnly?: boolean,
) =>
  createGroupChat({
    viewerUserId: VIEWER,
    viewerAccess: SESSION,
    title: "Saturday crew",
    chapterId: MUENCHEN,
    memberUserIds,
    announcementOnly,
  });

describe("createGroupChat", () => {
  it("opens the group and makes the creator its owner", async () => {
    await expect(create()).resolves.toEqual({ conversationId: "conv-1" });

    expect(createGroup).toHaveBeenCalledWith({
      title: "Saturday crew",
      chapterId: MUENCHEN,
      createdByUserId: VIEWER,
      memberUserIds: ["user-anna", "user-cara"],
      announcementOnly: false,
    });
  });

  it("passes the announcement choice on", async () => {
    await create(["user-anna"], true);

    expect(createGroup).toHaveBeenCalledWith(
      expect.objectContaining({ announcementOnly: true }),
    );
  });

  it("refuses a chapter that does not exist", async () => {
    getChapterCountryId.mockResolvedValue(null);

    await expect(create()).rejects.toThrow("unknownChapter");
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("keeps a passenger from starting a group", async () => {
    inChapter(
      { userId: VIEWER, role: "passenger" },
      { userId: "user-anna", role: "pilot" },
      { userId: "user-cara", role: "pilot" },
    );

    await expect(create()).rejects.toThrow("notOwner");
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("lets someone who is a passenger and a pilot here start a group", async () => {
    inChapter(
      { userId: VIEWER, role: "passenger,pilot" },
      { userId: "user-anna", role: "passenger" },
      { userId: "user-cara", role: "passenger" },
    );

    await expect(create()).resolves.toEqual({ conversationId: "conv-1" });
  });

  it("refuses someone who neither belongs to the chapter nor administers it", async () => {
    inChapter(
      { userId: "user-anna", role: "pilot" },
      { userId: "user-cara", role: "pilot" },
    );

    await expect(create()).rejects.toThrow("notOwner");
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("lets a country admin of the chapter's country open a group without being a member", async () => {
    inChapter(
      { userId: "user-anna", role: "pilot" },
      { userId: "user-cara", role: "pilot" },
    );
    listCountryAdmins.mockResolvedValue([{ userId: VIEWER }]);

    await expect(create()).resolves.toEqual({ conversationId: "conv-1" });
  });

  it("lets a superadmin open a group in any chapter", async () => {
    inChapter(
      { userId: "user-anna", role: "pilot" },
      { userId: "user-cara", role: "pilot" },
    );
    superadminsAmong.mockResolvedValue(new Set([VIEWER]));

    await expect(create()).resolves.toEqual({ conversationId: "conv-1" });
  });

  it("refuses a member who belongs to another chapter", async () => {
    await expect(create(["user-anna", "user-elsewhere"])).rejects.toThrow(
      "notReachable",
    );
    expect(createGroup).not.toHaveBeenCalled();
  });
});

describe("listGroupCandidates", () => {
  const list = () =>
    listGroupCandidates({
      viewerUserId: VIEWER,
      viewerAccess: SESSION,
      chapterId: MUENCHEN,
    });

  beforeEach(() =>
    inChapter(
      { userId: VIEWER, role: "admin", name: "Bo" },
      { userId: "user-cara", role: "pilot,admin", name: "Cara" },
      { userId: "user-anna", role: "pilot", name: "Anna" },
    ),
  );

  it("gives a chapter admin everyone else in the chapter with their roles, by name", async () => {
    await expect(list()).resolves.toEqual([
      {
        userId: "user-anna",
        name: "Anna",
        email: "user-anna@example.org",
        roles: ["pilot"],
      },
      {
        userId: "user-cara",
        name: "Cara",
        email: "user-cara@example.org",
        roles: ["pilot", "admin"],
      },
    ]);
  });

  it("gives a pilot of the chapter the roster", async () => {
    chapterRows[0] = { userId: VIEWER, role: "pilot", name: "Bo" };

    await expect(list()).resolves.toHaveLength(2);
  });

  it("gives a country admin of the chapter's country the roster", async () => {
    chapterRows = chapterRows.slice(1);
    listCountryAdmins.mockResolvedValue([{ userId: VIEWER }]);

    await expect(list()).resolves.toHaveLength(2);
  });

  it("gives a superadmin the roster of any chapter", async () => {
    chapterRows = chapterRows.slice(1);
    superadminsAmong.mockResolvedValue(new Set([VIEWER]));

    await expect(list()).resolves.toHaveLength(2);
  });

  it("keeps the roster from a passenger of the chapter", async () => {
    chapterRows[0] = { userId: VIEWER, role: "passenger", name: "Bo" };

    await expect(list()).rejects.toThrow("notMember");
  });

  it("keeps the roster from someone outside the chapter", async () => {
    chapterRows = chapterRows.slice(1);

    await expect(list()).rejects.toThrow("notMember");
  });

  it("refuses a chapter that does not exist", async () => {
    getChapterCountryId.mockResolvedValue(null);

    await expect(list()).rejects.toThrow("unknownChapter");
  });
});
