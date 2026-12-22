import { requireCatalogueOwner } from "@/lib/auth-guards";
import {
  createEmbedAction,
  deleteEmbedAction,
  updateEmbedAction,
} from "./actions";
import * as embeds from "./facade";

jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
  revalidateTag: jest.fn(),
  updateTag: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/auth-guards", () => ({ requireCatalogueOwner: jest.fn() }));
jest.mock("./facade");

const mocked = <T extends (...args: never[]) => unknown>(fn: T) =>
  fn as unknown as jest.Mock;

const DENIED = new Error("forbidden");
const ID = "embed00001";

beforeEach(() => {
  jest.resetAllMocks();
  mocked(requireCatalogueOwner).mockRejectedValue(DENIED);
});

it("guards creation with the scope being created", async () => {
  await expect(
    createEmbedAction({ scope: "country", countryId: "dk", name: "Site" }),
  ).rejects.toBe(DENIED);
  expect(requireCatalogueOwner).toHaveBeenCalledWith(
    expect.objectContaining({ scope: "country", countryId: "dk" }),
  );
  expect(embeds.createEmbed).not.toHaveBeenCalled();
});

it("guards update and delete with the stored owner", async () => {
  const owner = { scope: "chapter", chapterId: "c-1" };
  mocked(embeds.getEmbedOwner).mockResolvedValue(owner);
  await expect(updateEmbedAction(ID, { name: "x" })).rejects.toBe(DENIED);
  await expect(deleteEmbedAction(ID)).rejects.toBe(DENIED);
  expect(mocked(requireCatalogueOwner).mock.calls).toEqual([[owner], [owner]]);
  expect(embeds.updateEmbed).not.toHaveBeenCalled();
  expect(embeds.deleteEmbed).not.toHaveBeenCalled();
});

it("refuses an unknown embed", async () => {
  mocked(embeds.getEmbedOwner).mockResolvedValue(null);
  expect(await deleteEmbedAction(ID)).toEqual({
    ok: false,
    error: "unknownEmbed",
  });
});
