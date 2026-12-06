import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import type { Access } from "@/lib/access";
import {
  createGroupChat,
  listGroupCandidates,
} from "@/use-cases/chat/create-group-chat";

jest.mock("@/features/chapters", () => ({
  chapters: { getChapterCountryId: jest.fn() },
}));
jest.mock("@/features/chat", () => ({
  GROUP_MAX_MEMBERS: 1000,
  chat: { createGroup: jest.fn() },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembersOfChapters: jest.fn() },
}));

const getChapterCountryId = chapters.getChapterCountryId as jest.Mock;
const createGroup = chat.createGroup as jest.Mock;
const listMembersOfChapters = membership.listMembersOfChapters as jest.Mock;

const VIEWER = "user-bo";
const MUENCHEN = "chapter-muenchen";

const access = (patch: Partial<Access> = {}): Access => ({
  role: null,
  countryAdminOf: [],
  memberships: [],
  ...patch,
});

const chapterMembers = (...userIds: string[]) =>
  listMembersOfChapters.mockResolvedValue(
    userIds.map((userId) => ({
      userId,
      organizationId: MUENCHEN,
      role: userId === VIEWER ? "pilot" : "passenger",
    })),
  );

const create = (
  viewerAccess = access(),
  memberUserIds = ["user-anna", "user-cara"],
) =>
  createGroupChat({
    viewerUserId: VIEWER,
    viewerAccess,
    title: "Saturday crew",
    chapterId: MUENCHEN,
    memberUserIds,
  });

beforeEach(() => {
  jest.clearAllMocks();
  getChapterCountryId.mockResolvedValue("country-de");
  chapterMembers(VIEWER, "user-anna", "user-cara");
  createGroup.mockResolvedValue({ id: "conv-1" });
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

  it("refuses a chapter that does not exist", async () => {
    getChapterCountryId.mockResolvedValue(null);

    await expect(create()).rejects.toThrow("unknownChapter");
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("keeps a passenger from starting a group", async () => {
    listMembersOfChapters.mockResolvedValue([
      { userId: VIEWER, organizationId: MUENCHEN, role: "passenger" },
      { userId: "user-anna", organizationId: MUENCHEN, role: "pilot" },
      { userId: "user-cara", organizationId: MUENCHEN, role: "pilot" },
    ]);

    await expect(create()).rejects.toThrow("notOwner");
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("lets someone who is a pilot here start a group, though a passenger elsewhere", async () => {
    listMembersOfChapters.mockResolvedValue([
      { userId: VIEWER, organizationId: MUENCHEN, role: "passenger,pilot" },
      { userId: "user-anna", organizationId: MUENCHEN, role: "passenger" },
      { userId: "user-cara", organizationId: MUENCHEN, role: "passenger" },
    ]);

    await expect(create()).resolves.toEqual({ conversationId: "conv-1" });
  });

  it("refuses a creator who does not belong to the chapter", async () => {
    chapterMembers("user-anna", "user-cara");

    await expect(create()).rejects.toThrow("notMember");
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("lets a chapter admin open a group without being a member", async () => {
    chapterMembers("user-anna", "user-cara");

    await expect(
      create(
        access({ memberships: [{ chapterId: MUENCHEN, roles: ["admin"] }] }),
      ),
    ).resolves.toEqual({ conversationId: "conv-1" });
  });

  it("lets a country admin of the chapter's country open a group", async () => {
    chapterMembers("user-anna", "user-cara");

    await expect(
      create(access({ countryAdminOf: ["country-de"] })),
    ).resolves.toEqual({ conversationId: "conv-1" });
  });

  it("refuses a member who belongs to another chapter", async () => {
    await expect(
      create(access(), ["user-anna", "user-elsewhere"]),
    ).rejects.toThrow("notReachable");
    expect(createGroup).not.toHaveBeenCalled();
  });
});

describe("createGroupChat tied to a role", () => {
  const ADMIN = access({
    memberships: [{ chapterId: MUENCHEN, roles: ["admin"] }],
  });

  beforeEach(() =>
    listMembersOfChapters.mockResolvedValue([
      { userId: VIEWER, role: "admin,pilot" },
      { userId: "user-anna", role: "pilot" },
      { userId: "user-cara", role: "passenger" },
      { userId: "user-dina", role: "pilot,admin" },
    ]),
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

  it("lets a role group start with fewer than two others", async () => {
    listMembersOfChapters.mockResolvedValue([
      { userId: VIEWER, role: "admin" },
    ]);

    await expect(createFollowing(ADMIN, [])).resolves.toEqual({
      conversationId: "conv-1",
    });
  });

  it("keeps a pilot of the chapter from tying a group to a role", async () => {
    await expect(
      createFollowing(
        access({ memberships: [{ chapterId: MUENCHEN, roles: ["pilot"] }] }),
        [],
      ),
    ).rejects.toThrow("notMember");
    expect(createGroup).not.toHaveBeenCalled();
  });

  it("refuses a hand-picked member from another chapter", async () => {
    await expect(createFollowing(ADMIN, ["user-elsewhere"])).rejects.toThrow(
      "notReachable",
    );
  });
});

describe("listGroupCandidates", () => {
  const roster = () =>
    listMembersOfChapters.mockResolvedValue([
      {
        userId: VIEWER,
        role: "admin",
        user: { name: "Bo", email: "bo@example.org" },
      },
      {
        userId: "user-cara",
        role: "pilot,admin",
        user: { name: "Cara", email: "cara@example.org" },
      },
      {
        userId: "user-anna",
        role: "pilot",
        user: { name: "Anna", email: "anna@example.org" },
      },
    ]);

  const list = (viewerAccess: Access) =>
    listGroupCandidates({
      viewerUserId: VIEWER,
      viewerAccess,
      chapterId: MUENCHEN,
    });

  it("gives a chapter admin everyone else in the chapter with their roles", async () => {
    roster();

    await expect(
      list(
        access({ memberships: [{ chapterId: MUENCHEN, roles: ["admin"] }] }),
      ),
    ).resolves.toEqual([
      {
        userId: "user-anna",
        name: "Anna",
        email: "anna@example.org",
        roles: ["pilot"],
      },
      {
        userId: "user-cara",
        name: "Cara",
        email: "cara@example.org",
        roles: ["pilot", "admin"],
      },
    ]);
  });

  it("gives a country admin of the chapter's country the roster", async () => {
    roster();

    await expect(
      list(access({ countryAdminOf: ["country-de"] })),
    ).resolves.toHaveLength(2);
  });

  it("keeps the roster from a pilot of the chapter", async () => {
    roster();

    await expect(
      list(
        access({ memberships: [{ chapterId: MUENCHEN, roles: ["pilot"] }] }),
      ),
    ).rejects.toThrow("notMember");
    expect(listMembersOfChapters).not.toHaveBeenCalled();
  });

  it("keeps the roster from an admin of another chapter", async () => {
    await expect(
      list(
        access({
          memberships: [{ chapterId: "chapter-berlin", roles: ["admin"] }],
          countryAdminOf: ["country-dk"],
        }),
      ),
    ).rejects.toThrow("notMember");
  });

  it("refuses a chapter that does not exist", async () => {
    getChapterCountryId.mockResolvedValue(null);

    await expect(list(access({ role: "superadmin" }))).rejects.toThrow(
      "unknownChapter",
    );
  });
});
