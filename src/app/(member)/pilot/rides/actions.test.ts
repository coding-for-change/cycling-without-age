import { requireAuth } from "@/lib/auth-guards";
import { presignGet } from "@/lib/storage";
import { readableManual } from "@/use-cases/file-access";
import { manualLinkAction } from "./actions";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/navigation", () => ({ unstable_rethrow: jest.fn() }));
jest.mock("@sentry/nextjs", () => ({ captureException: jest.fn() }));
jest.mock("@/features/rides", () => ({ rides: {}, rideRef: {} }));
jest.mock("@/use-cases/sign-up-for-ride", () => ({}));
jest.mock("@/use-cases/file-access", () => ({ readableManual: jest.fn() }));
jest.mock("@/lib/storage", () => ({
  extensionOf: () => "pdf",
  presignGet: jest.fn(async () => "https://storage.example/signed"),
}));
jest.mock("@/lib/auth-guards", () => ({ requireAuth: jest.fn() }));

const session = { user: { id: "pilot-1" } };
const refused = { ok: false, error: "generic" };

beforeEach(() => {
  jest.clearAllMocks();
  (requireAuth as jest.Mock).mockResolvedValue(session);
});

describe("manualLinkAction", () => {
  it("signs a link to a manual the pilot may read", async () => {
    (readableManual as jest.Mock).mockResolvedValue({
      id: "file1",
      key: "k",
      mime: "application/pdf",
    });
    await expect(manualLinkAction("file1")).resolves.toEqual({
      ok: true,
      url: "https://storage.example/signed",
    });
    expect(readableManual).toHaveBeenCalledWith(session, "file1");
  });

  it("signs nothing for a file that is not a readable manual", async () => {
    (readableManual as jest.Mock).mockResolvedValue(null);
    await expect(manualLinkAction("photo1")).resolves.toEqual(refused);
    expect(presignGet).not.toHaveBeenCalled();
  });

  it("looks nothing up for a signed-out visitor", async () => {
    (requireAuth as jest.Mock).mockRejectedValue(new Error("redirect"));
    await expect(manualLinkAction("file1")).rejects.toThrow("redirect");
    expect(readableManual).not.toHaveBeenCalled();
  });

  it("refuses an id that is not one", async () => {
    await expect(manualLinkAction("../etc")).resolves.toEqual(refused);
    await expect(manualLinkAction({ id: "x" })).resolves.toEqual(refused);
    expect(requireAuth).not.toHaveBeenCalled();
  });
});
