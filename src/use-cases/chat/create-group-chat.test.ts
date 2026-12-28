import { admins } from "@/features/admins";
import { blocks } from "@/features/blocks";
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
jest.mock("@/features/blocks", () => ({
  blocks: { isBlockedBetween: jest.fn() },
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

const isBlockedBetween = blocks.isBlockedBetween as jest.Mock;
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
  isBlockedBetween.mockResolvedValue(false);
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
      followsRole: null,
      roleMemberUserIds: [],
      announcementOnly: false,
    });
  });

  it("passes the announcement choice on", async () => {
    await create(["user-anna"], true);

    expect(createGroup).toHaveBeenCalledWith(
      expect.objectContaining({ announcementOnly: true }),
    );
  });

  it("is no way around a block between two people", async () => {
    isBlockedBetween.mockResolvedValue(true);

    await expect(create(["user-anna"])).rejects.toThrow("unavailable");
    expect(createGroup).not.toHaveBeenCalled();

    await create(["user-anna", "user-cara"]);
    expect(createGroup).toHaveBeenCalled();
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

describe("createGroupChat tied to a role", () => {
  const ADMIN: Access = {
    ...SESSION,
    memberships: [{ chapterId: MUENCHEN, roles: ["admin"] }],
  };

  beforeEach(() =>
    inChapter(
      { userId: VIEWER, role: "admin,pilot" },
      { userId: "user-anna", role: "pilot" },
      { userId: "user-cara", role: "passenger" },
      { userId: "user-dina", role: "pilot,admin" },
    ),
  );

  const createFollowing = (viewerAccess: Access, memberUserIds: string[]) =>
    createGroupChat({
      viewerUserId: VIEWER,
      viewerAccess,
      title: "All pilots",
      chapterId: MUENCHEN,
      memberUserIds,
      followsRole: "pilot",
      announcementOnly: true,
    });

  it("brings in every holder of the role, plus the hand-picked, and counts a creator who holds it as in by the role", async () => {
    await createFollowing(ADMIN, ["user-cara"]);

    expect(createGroup).toHaveBeenCalledWith({
      title: "All pilots",
      chapterId: MUENCHEN,
      createdByUserId: VIEWER,
      memberUserIds: ["user-anna", "user-dina", "user-cara"],
      followsRole: "pilot",
      roleMemberUserIds: [VIEWER, "user-anna", "user-dina"],
      announcementOnly: true,
    });
  });

  it("lets a role group start with nobody picked by hand", async () => {
    inChapter({ userId: VIEWER, role: "admin" });

    await expect(createFollowing(ADMIN, [])).resolves.toEqual({
      conversationId: "conv-1",
    });
  });

  it("keeps a pilot of the chapter from tying a group to a role", async () => {
    inChapter({ userId: VIEWER, role: "pilot" });

    await expect(createFollowing(SESSION, [])).rejects.toThrow(
      "notChapterMember",
    );
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("refuses a hand-picked member from another chapter", async () => {
    await expect(createFollowing(ADMIN, ["user-elsewhere"])).rejects.toThrow(
      "notReachable",
    );
  });
});

describe("listGroupCandidates", () => {
  const list = (viewerAccess: Access = SESSION) =>
    listGroupCandidates({
      viewerUserId: VIEWER,
      viewerAccess,
      chapterId: MUENCHEN,
    });

  beforeEach(() =>
    inChapter(
      { userId: VIEWER, role: "admin", name: "Bo" },
      { userId: "user-cara", role: "pilot,admin", name: "Cara" },
      { userId: "user-anna", role: "pilot", name: "Anna" },
    ),
  );

  it("gives a chapter admin everyone else in the chapter with their roles, by name, and lets them tie roles", async () => {
    await expect(
      list({
        ...SESSION,
        memberships: [{ chapterId: MUENCHEN, roles: ["admin"] }],
      }),
    ).resolves.toEqual({
      people: [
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
      ],
      tiesRoles: true,
    });
  });

  it("gives a pilot of the chapter the roster but no role ties", async () => {
    chapterRows[0] = { userId: VIEWER, role: "pilot", name: "Bo" };

    const result = await list();
    expect(result.people).toHaveLength(2);
    expect(result.tiesRoles).toBe(false);
  });

  it("gives a country admin of the chapter's country the roster", async () => {
    chapterRows = chapterRows.slice(1);
    listCountryAdmins.mockResolvedValue([{ userId: VIEWER }]);

    await expect(
      list({ ...SESSION, countryAdminOf: ["country-de"] }),
    ).resolves.toMatchObject({ tiesRoles: true });
  });

  it("gives a superadmin the roster of any chapter", async () => {
    chapterRows = chapterRows.slice(1);
    superadminsAmong.mockResolvedValue(new Set([VIEWER]));

    await expect(
      list({ ...SESSION, role: "superadmin" }),
    ).resolves.toMatchObject({
      people: [{ userId: "user-anna" }, { userId: "user-cara" }],
      tiesRoles: true,
    });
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
