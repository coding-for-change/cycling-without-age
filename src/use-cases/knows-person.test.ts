import { chat } from "@/features/chat";
import { knowsPerson } from "@/use-cases/knows-person";
import { relationTo, type PersonTarget } from "@/use-cases/person-access";

jest.mock("@/features/chat", () => ({
  chat: { shareConversation: jest.fn() },
}));
jest.mock("@/use-cases/person-access", () => ({ relationTo: jest.fn() }));

const relation = relationTo as jest.Mock;
const share = chat.shareConversation as jest.Mock;
const viewer = {
  user: { id: "me" },
  access: { role: null, countryAdminOf: [], memberships: [] },
};
const person = (kind: "user" | "passenger") =>
  ({ subject: { kind, id: "anna" } }) as PersonTarget;

beforeEach(() => {
  jest.resetAllMocks();
  relation.mockResolvedValue(null);
  share.mockResolvedValue(false);
});

it("knows someone whose profile is visible", async () => {
  relation.mockResolvedValue("peer");
  expect(await knowsPerson(viewer, person("user"))).toBe(true);
});

it("knows someone from a shared chat, such as another rider", async () => {
  share.mockResolvedValue(true);
  expect(await knowsPerson(viewer, person("user"))).toBe(true);
  expect(share).toHaveBeenCalledWith("me", "anna");
});

it("knows neither a stranger nor a rider without an account out of sight", async () => {
  expect(await knowsPerson(viewer, person("user"))).toBe(false);
  share.mockResolvedValue(true);
  expect(await knowsPerson(viewer, person("passenger"))).toBe(false);
});
