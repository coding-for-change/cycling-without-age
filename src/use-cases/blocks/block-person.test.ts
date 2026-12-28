import { blocks } from "@/features/blocks";
import { domainCode } from "@/lib/domain-error";
import { blockPerson } from "@/use-cases/blocks/block-person";
import { knowsPerson } from "@/use-cases/knows-person";
import { resolvePerson } from "@/use-cases/person-access";

jest.mock("@/features/blocks", () => ({ blocks: { block: jest.fn() } }));
jest.mock("@/use-cases/knows-person", () => ({ knowsPerson: jest.fn() }));
jest.mock("@/use-cases/person-access", () => ({ resolvePerson: jest.fn() }));

const viewer = {
  user: { id: "me" },
  access: { role: null, countryAdminOf: [], memberships: [] },
};
const block = blocks.block as jest.Mock;
const codeOf = (userId: string) =>
  blockPerson(viewer, userId).then(() => null, domainCode);

beforeEach(() => {
  jest.resetAllMocks();
  (resolvePerson as jest.Mock).mockResolvedValue({
    subject: { kind: "user", id: "anna" },
  });
  (knowsPerson as jest.Mock).mockResolvedValue(true);
});

it("blocks someone the viewer knows", async () => {
  expect(await codeOf("anna")).toBeNull();
  expect(block).toHaveBeenCalledWith("me", "anna");
});

it("refuses oneself", async () => {
  expect(await codeOf("me")).toBe("self");
  expect(block).not.toHaveBeenCalled();
});

it("answers the same for a stranger and for nobody", async () => {
  (knowsPerson as jest.Mock).mockResolvedValue(false);
  expect(await codeOf("stranger")).toBe("unknownPerson");
  (resolvePerson as jest.Mock).mockResolvedValue(null);
  expect(await codeOf("nobody")).toBe("unknownPerson");
  expect(block).not.toHaveBeenCalled();
});
