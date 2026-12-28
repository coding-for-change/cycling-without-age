import { prisma } from "@/lib/prisma";
import { chapters } from "@/features/chapters";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    storedFile: { findUnique: jest.fn() },
    organization: { update: jest.fn(async () => ({ id: "ch1" })) },
  },
}));

const file = prisma.storedFile.findUnique as jest.Mock;
const update = prisma.organization.update as jest.Mock;

const UPLOAD = {
  id: "file1",
  key: "files/chapterBanner/file1.webp",
  kind: "chapterBanner",
  mime: "image/webp",
  uploadedByUserId: "admin",
  chapterBanner: null,
};

const setBanner = (actorUserId = "admin") =>
  chapters.updateChapter("ch1", { bannerFileId: "file1" }, actorUserId);

beforeEach(() => jest.clearAllMocks());

describe("setting a chapter's picture", () => {
  it("takes the admin's own fresh upload", async () => {
    file.mockResolvedValue(UPLOAD);
    await setBanner();
    expect(update).toHaveBeenCalledWith({
      where: { id: "ch1" },
      data: { bannerFileId: "file1" },
    });
  });

  it("keeps the picture the chapter already has, whoever uploaded it", async () => {
    file.mockResolvedValue({ ...UPLOAD, chapterBanner: { id: "ch1" } });
    await setBanner("someone-else");
    expect(update).toHaveBeenCalled();
  });

  it.each([
    ["a file that does not exist", null],
    ["someone else's upload", { ...UPLOAD, uploadedByUserId: "other" }],
    ["a file of another kind", { ...UPLOAD, kind: "damagePhoto" }],
    ["another chapter's picture", { ...UPLOAD, chapterBanner: { id: "ch2" } }],
  ])("refuses %s", async (_case, found) => {
    file.mockResolvedValue(found);
    await expect(setBanner()).rejects.toMatchObject({ code: "invalidFile" });
    expect(update).not.toHaveBeenCalled();
  });

  it("removes the picture without looking anything up", async () => {
    await chapters.updateChapter("ch1", { bannerFileId: null }, "admin");
    expect(file).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({
      where: { id: "ch1" },
      data: { bannerFileId: null },
    });
  });
});

describe("reading a chapter's picture in public", () => {
  it("serves a picture a chapter shows", async () => {
    file.mockResolvedValue({ ...UPLOAD, chapterBanner: { id: "ch1" } });
    expect(await chapters.publicBanner("file1")).toEqual({
      id: "file1",
      key: UPLOAD.key,
      mime: "image/webp",
    });
  });

  it("hides an upload no chapter shows, and any other kind of file", async () => {
    file.mockResolvedValue(UPLOAD);
    expect(await chapters.publicBanner("file1")).toBeNull();
    file.mockResolvedValue({
      ...UPLOAD,
      kind: "damagePhoto",
      chapterBanner: { id: "ch1" },
    });
    expect(await chapters.publicBanner("file1")).toBeNull();
  });
});
