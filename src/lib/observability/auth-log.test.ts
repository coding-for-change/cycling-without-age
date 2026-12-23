import { authLog } from "./auth-log";
import { logger } from "./logger";

jest.mock("./logger", () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe("authLog", () => {
  beforeEach(() => jest.clearAllMocks());

  it("logs an uncaught endpoint error at error level with the error attached", () => {
    const failure = new Error("GatewayAPI 401: unauthorized");
    authLog("error", "Error", failure);

    expect(logger.error).toHaveBeenCalledWith(
      { source: "better-auth", err: failure },
      "Error",
    );
  });

  it("scrubs personal data from the message and the extra arguments", () => {
    authLog("warn", "No user for anna@example.org", {
      phoneNumber: "+4520123456",
      note: "sent to +45 20 12 34 56",
    });

    expect(logger.warn).toHaveBeenCalledWith(
      {
        source: "better-auth",
        details: [{ phoneNumber: "[redacted]", note: "sent to [phone]" }],
      },
      "No user for [email]",
    );
  });

  it("falls back to a fixed message when better-auth passes none", () => {
    authLog("info", "");

    expect(logger.info).toHaveBeenCalledWith(
      { source: "better-auth" },
      "better-auth",
    );
  });
});
