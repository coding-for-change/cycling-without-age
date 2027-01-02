import { chapters } from "@/features/chapters";
import { embeds } from "@/features/embeds";
import { fleet } from "@/features/fleet";
import { personProfiles } from "@/features/person-profiles";
import { rides } from "@/features/rides";
import { fileKindOf } from "@/lib/storage";
import { publicFile, readableFile, readableManual } from "./file-access";
import { accessPerson } from "./person-access";
import { readableTrainingAttachment } from "./training-access";

jest.mock("@/features/chapters", () => ({
  chapters: { publicBanner: jest.fn() },
}));
jest.mock("@/features/fleet", () => ({ fleet: { fileReadRule: jest.fn() } }));
jest.mock("@/features/rides", () => ({
  rides: {
    photoReadRule: jest.fn(),
    publicEventPhoto: jest.fn(),
    pastEventPhoto: jest.fn(),
  },
}));
jest.mock("@/features/embeds", () => ({
  embeds: { showsPastPhotos: jest.fn() },
}));
jest.mock("./public-embed", () => ({ embedPastSince: (now: Date) => now }));
jest.mock("@/lib/storage", () => ({ fileKindOf: jest.fn() }));
jest.mock("@/features/person-profiles", () => ({
  personProfiles: { findPhoto: jest.fn() },
}));
jest.mock("@/lib/auth-guards", () => ({
  canReadFile: (_session: unknown, rule: { kind: string }) =>
    rule.kind === "anyone",
}));
jest.mock("./person-access", () => ({ accessPerson: jest.fn() }));
jest.mock("./training-access", () => ({
  readableTrainingAttachment: jest.fn(),
}));

const viewer = {
  user: { id: "rider-karl" },
  access: { role: null, countryAdminOf: [], memberships: [] },
};
const photo = {
  id: "file-1",
  key: "files/profilePhoto/1.webp",
  mime: "image/webp",
};

beforeEach(() => jest.clearAllMocks());

describe("readableManual", () => {
  it("serves manuals by the fleet rules and no other kind of file", async () => {
    (personProfiles.findPhoto as jest.Mock).mockResolvedValue(null);
    (fleet.fileReadRule as jest.Mock).mockResolvedValue({
      file: photo,
      rule: { kind: "anyone" },
    });
    (fileKindOf as jest.Mock).mockResolvedValue("typeManual");
    expect(await readableManual(viewer, "file-1")).toEqual(photo);

    (fileKindOf as jest.Mock).mockResolvedValue("entrancePhoto");
    expect(await readableManual(viewer, "file-1")).toBeNull();
  });
});

describe("readableFile", () => {
  it("serves a profile photo only to someone who may see the person", async () => {
    (personProfiles.findPhoto as jest.Mock).mockResolvedValue({
      subject: { kind: "passenger", id: "managed-greta" },
      file: photo,
    });
    (accessPerson as jest.Mock).mockResolvedValue(null);
    expect(await readableFile(viewer, "file-1")).toBeNull();

    (accessPerson as jest.Mock).mockResolvedValue({ relation: "peer" });
    expect(await readableFile(viewer, "file-1")).toEqual(photo);
    expect(fleet.fileReadRule).not.toHaveBeenCalled();
  });

  it("leaves fleet files to the fleet rules", async () => {
    (personProfiles.findPhoto as jest.Mock).mockResolvedValue(null);
    (fileKindOf as jest.Mock).mockResolvedValue("trishawPhoto");
    (fleet.fileReadRule as jest.Mock).mockResolvedValue({
      file: photo,
      rule: { kind: "anyone" },
    });
    expect(await readableFile(viewer, "file-1")).toEqual(photo);
  });

  it("leaves ride photos to the ride rules", async () => {
    (personProfiles.findPhoto as jest.Mock).mockResolvedValue(null);
    (fileKindOf as jest.Mock).mockResolvedValue("ridePhoto");
    (rides.photoReadRule as jest.Mock).mockResolvedValue({
      file: photo,
      rule: { kind: "members" },
    });
    expect(await readableFile(viewer, "file-1")).toBeNull();
    expect(fleet.fileReadRule).not.toHaveBeenCalled();
  });

  it("leaves training attachments to the training rules", async () => {
    (personProfiles.findPhoto as jest.Mock).mockResolvedValue(null);
    (fileKindOf as jest.Mock).mockResolvedValue("trainingAttachment");
    (readableTrainingAttachment as jest.Mock).mockResolvedValue(photo);
    expect(await readableFile(viewer, "file-1")).toEqual(photo);
    expect(readableTrainingAttachment).toHaveBeenCalledWith(viewer, "file-1");
    expect(fleet.fileReadRule).not.toHaveBeenCalled();
  });

  it("returns nothing for an unknown file", async () => {
    (personProfiles.findPhoto as jest.Mock).mockResolvedValue(null);
    (fileKindOf as jest.Mock).mockResolvedValue(null);
    expect(await readableFile(viewer, "nope")).toBeNull();
    expect(fleet.fileReadRule).not.toHaveBeenCalled();
  });
});

describe("publicFile", () => {
  it("asks the rides feature about a ride photo", async () => {
    (fileKindOf as jest.Mock).mockResolvedValue("ridePhoto");
    (rides.publicEventPhoto as jest.Mock).mockResolvedValue(photo);
    expect(await publicFile("file-1")).toBe(photo);
  });

  it("asks the chapters feature about a chapter picture", async () => {
    (fileKindOf as jest.Mock).mockResolvedValue("chapterBanner");
    (chapters.publicBanner as jest.Mock).mockResolvedValue(photo);
    expect(await publicFile("file-1")).toBe(photo);
    expect(rides.publicEventPhoto).not.toHaveBeenCalled();
  });

  it("never serves any other kind of file without a session", async () => {
    (fileKindOf as jest.Mock).mockResolvedValue("trishawPhoto");
    expect(await publicFile("file-1")).toBeNull();
    expect(rides.publicEventPhoto).not.toHaveBeenCalled();
  });
});

describe("publicFile past event photos", () => {
  beforeEach(() => {
    (fileKindOf as jest.Mock).mockResolvedValue("ridePhoto");
    (rides.publicEventPhoto as jest.Mock).mockResolvedValue(null);
    (rides.pastEventPhoto as jest.Mock).mockResolvedValue({
      file: photo,
      chapterId: "chapter-1",
    });
  });

  it("serves one when an embed of the chapter opted in", async () => {
    (embeds.showsPastPhotos as jest.Mock).mockResolvedValue(true);
    expect(await publicFile("file-1")).toEqual(photo);
    expect(embeds.showsPastPhotos).toHaveBeenCalledWith("chapter-1");
  });

  it("keeps it private while no embed opted in", async () => {
    (embeds.showsPastPhotos as jest.Mock).mockResolvedValue(false);
    expect(await publicFile("file-1")).toBeNull();
  });

  it("keeps it private outside the window even with an opted-in embed", async () => {
    (rides.pastEventPhoto as jest.Mock).mockResolvedValue(null);
    (embeds.showsPastPhotos as jest.Mock).mockResolvedValue(true);
    expect(await publicFile("file-1")).toBeNull();
    expect(embeds.showsPastPhotos).not.toHaveBeenCalled();
  });
});
