import { activity } from "@/lib/activity";
import { domainCode } from "@/lib/domain-error";
import { embeds, embedHost, embedInput, embedPatch } from "@/features/embeds";
import * as rows from "./services/embeds";
import * as views from "./services/views";

jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/activity", () => ({
  activity: { record: jest.fn(), recordMany: jest.fn() },
}));
jest.mock("./services/embeds");
jest.mock("./services/views");

const mocked = <T extends (...args: never[]) => unknown>(fn: T) =>
  fn as unknown as jest.Mock;

const NOW = new Date("2026-12-22T10:00:00Z");

const row = (over: Record<string, unknown> = {}) => ({
  id: "embed00001",
  name: "Website",
  scope: "chapter",
  countryId: null,
  chapterId: "chapter-1",
  locale: null,
  layout: "list",
  showPastPhotos: false,
  ...over,
});

beforeEach(() => jest.resetAllMocks());

describe("embedInput", () => {
  it("fills in the defaults", () => {
    expect(
      embedInput.parse({ scope: "chapter", chapterId: "c", name: " Site " }),
    ).toEqual({
      scope: "chapter",
      chapterId: "c",
      name: "Site",
      locale: null,
      layout: "list",
      showPastPhotos: false,
    });
  });

  it.each([
    { scope: "chapter", countryId: "x", name: "a" },
    { scope: "country", chapterId: "x", name: "a" },
    { scope: "country", countryId: "x", chapterId: "y", name: "a" },
    { scope: "global", name: "a" },
  ])("refuses an owner that does not match its scope: %j", (input) => {
    expect(embedInput.safeParse(input).success).toBe(false);
  });

  it("never lets a patch move an embed or fill in defaults", () => {
    expect(embedPatch.safeParse({ chapterId: "other" }).success).toBe(false);
    expect(embedPatch.parse({ name: "New" })).toEqual({ name: "New" });
  });
});

describe("embedHost", () => {
  it.each([
    ["www.Cykling.dk", "cykling.dk"],
    ["localhost", "localhost"],
    ["<script>", "other"],
    ["a".repeat(300), "other"],
    ["", "other"],
    [null, "other"],
  ])("turns %s into %s", (input, host) => {
    expect(embedHost(input)).toBe(host);
  });
});

describe("updateEmbed", () => {
  it("writes one history line per changed field", async () => {
    mocked(rows.findEmbedById).mockResolvedValue(row());
    mocked(rows.updateEmbedById).mockResolvedValue(row({ layout: "cards" }));
    await embeds.updateEmbed(
      "embed00001",
      { name: "Website", layout: "cards" },
      "admin",
    );
    expect(mocked(activity.recordMany).mock.calls[0][0]).toEqual([
      expect.objectContaining({
        embedId: "embed00001",
        chapterId: "chapter-1",
        type: "embedUpdated",
        payload: expect.objectContaining({
          field: "layout",
          from: "list",
          to: "cards",
        }),
      }),
    ]);
  });

  it("writes nothing when nothing changed", async () => {
    mocked(rows.findEmbedById).mockResolvedValue(row());
    await embeds.updateEmbed("embed00001", { layout: "list" }, "admin");
    expect(rows.updateEmbedById).not.toHaveBeenCalled();
    expect(activity.recordMany).not.toHaveBeenCalled();
  });

  it("refuses an unknown embed", async () => {
    mocked(rows.findEmbedById).mockResolvedValue(null);
    const error = await embeds
      .updateEmbed("embed00001", { layout: "list" }, "admin")
      .catch((e: unknown) => e);
    expect(domainCode(error)).toBe("unknownEmbed");
  });
});

describe("recordView", () => {
  const owner = { scope: "chapter", countryId: null, chapterId: "chapter-1" };
  const day = new Date("2026-12-22T00:00:00Z");

  it("ignores an embed that does not exist", async () => {
    mocked(rows.findEmbedOwner).mockResolvedValue(null);
    expect(await embeds.recordView("embed00001", "a.dk", NOW)).toBe(false);
    expect(views.incrementView).not.toHaveBeenCalled();
  });

  it("counts a host seen for the first time", async () => {
    mocked(rows.findEmbedOwner).mockResolvedValue(owner);
    mocked(views.findHostView).mockResolvedValue(null);
    mocked(views.countHostsOn).mockResolvedValue(3);
    await embeds.recordView("embed00001", "a.dk", NOW);
    expect(views.deleteViewsBefore).toHaveBeenCalledWith(
      "embed00001",
      new Date("2026-11-23T00:00:00Z"),
    );
    expect(views.incrementView).toHaveBeenCalledWith("embed00001", day, "a.dk");
  });

  it("folds new hosts into other once the day is full", async () => {
    mocked(rows.findEmbedOwner).mockResolvedValue(owner);
    mocked(views.findHostView).mockResolvedValue(null);
    mocked(views.countHostsOn).mockResolvedValue(50);
    await embeds.recordView("embed00001", "spam.dk", NOW);
    expect(views.incrementView).toHaveBeenCalledWith(
      "embed00001",
      day,
      "other",
    );
  });
});

describe("getUsage", () => {
  it("covers 30 days and sums hosts", async () => {
    mocked(views.findViewsSince).mockResolvedValue([
      { day: new Date("2026-12-20"), host: "a.dk", views: 2 },
      { day: new Date("2026-12-22"), host: "a.dk", views: 1 },
      { day: new Date("2026-12-22"), host: "b.dk", views: 9 },
    ]);
    const usage = await embeds.getUsage("embed00001", NOW);
    expect(usage.total).toBe(12);
    expect(usage.days).toHaveLength(30);
    expect(usage.days.at(-1)).toEqual({ day: "2026-12-22", views: 10 });
    expect(usage.hosts).toEqual([
      { host: "b.dk", views: 9, lastSeen: "2026-12-22" },
      { host: "a.dk", views: 3, lastSeen: "2026-12-22" },
    ]);
  });
});
