import { blocks } from "@/features/blocks";
import { prisma } from "@/lib/prisma";
import { publishToUsers } from "@/lib/realtime";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    userBlock: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  },
}));

const db = prisma.userBlock as unknown as Record<
  "upsert" | "deleteMany" | "findMany" | "count",
  jest.Mock
>;

jest.mock("@/lib/realtime", () => ({ publishToUsers: jest.fn() }));

beforeEach(() => jest.resetAllMocks());

it("tells the open chats of both, without saying who blocked whom", async () => {
  await blocks.block("me", "anna");
  await blocks.unblock("me", "anna");

  expect(publishToUsers).toHaveBeenCalledTimes(2);
  expect(publishToUsers).toHaveBeenCalledWith(["me", "anna"], {
    type: "contacts.changed",
  });
});

it("takes back only one's own block", async () => {
  await blocks.unblock("me", "anna");
  expect(db.deleteMany).toHaveBeenCalledWith({
    where: { blockerId: "me", blockedId: "anna" },
  });
});

it("shuts the chat whichever of the two blocked the other", async () => {
  db.count.mockResolvedValue(1);

  expect(await blocks.isBlockedBetween("me", "anna")).toBe(true);
  expect(db.count).toHaveBeenCalledWith({
    where: {
      OR: [
        { blockerId: "me", blockedId: "anna" },
        { blockerId: "anna", blockedId: "me" },
      ],
    },
  });
});

it("finds who does not want to hear from a sender, and asks nothing for nobody", async () => {
  db.findMany.mockResolvedValue([{ blockerId: "bo" }]);

  expect(await blocks.blockersOf("anna", ["bo", "me"])).toEqual(
    new Set(["bo"]),
  );
  expect(await blocks.blockersOf("anna", [])).toEqual(new Set());
  expect(db.findMany).toHaveBeenCalledTimes(1);
});

it("names the other person of a block, whoever made it", async () => {
  db.findMany.mockResolvedValue([
    { blockerId: "me", blockedId: "anna" },
    { blockerId: "bo", blockedId: "me" },
  ]);
  expect(await blocks.blockedEitherWay("me")).toEqual(new Set(["anna", "bo"]));
});
