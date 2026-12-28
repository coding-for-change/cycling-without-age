import { blocks } from "@/features/blocks";
import { chat } from "@/features/chat";
import { presence } from "@/lib/realtime";
import {
  onlineAmong,
  watchableContactIds,
} from "@/use-cases/chat/online-status";

jest.mock("@/features/blocks", () => ({
  blocks: { blockedEitherWay: jest.fn(async () => new Set(["anna"])) },
}));
jest.mock("@/features/chat", () => ({
  chat: { listContactUserIds: jest.fn(async () => ["anna", "bo"]) },
}));
jest.mock("@/lib/realtime", () => ({
  presence: { isOnline: jest.fn(async (ids: string[]) => new Set(ids)) },
}));

it("shows nobody online across a block", async () => {
  expect(await onlineAmong("me", ["anna", "bo"])).toEqual(new Set(["bo"]));
  expect(presence.isOnline).toHaveBeenCalledWith(["bo"]);
  expect(blocks.blockedEitherWay).toHaveBeenCalledWith("me");
});

it("keeps them out of the live stream too", async () => {
  expect(await watchableContactIds("me")).toEqual(["bo"]);
  expect(chat.listContactUserIds).toHaveBeenCalledWith("me");
});
