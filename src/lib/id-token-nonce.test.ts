import { createHash } from "node:crypto";
import { requireRawNonce } from "./id-token-nonce";

describe("ID tokens from the apps", () => {
  const check = jest.fn(async () => true);
  const verifyIdToken = requireRawNonce(check);

  beforeEach(() => check.mockClear());

  it("are checked against the SHA-256 of the raw nonce, which the provider signed", async () => {
    await expect(verifyIdToken("token", "raw-nonce", "ctx")).resolves.toBe(
      true,
    );
    expect(check).toHaveBeenCalledWith(
      "token",
      createHash("sha256").update("raw-nonce").digest("hex"),
      "ctx",
    );
  });

  it("are refused without a nonce, so a leaked token cannot be replayed", async () => {
    await expect(verifyIdToken("token", undefined)).resolves.toBe(false);
    await expect(verifyIdToken("token", "")).resolves.toBe(false);
    expect(check).not.toHaveBeenCalled();
  });

  it("are refused when better-auth's own check fails", async () => {
    check.mockResolvedValueOnce(false);
    await expect(verifyIdToken("token", "raw-nonce")).resolves.toBe(false);
  });
});
