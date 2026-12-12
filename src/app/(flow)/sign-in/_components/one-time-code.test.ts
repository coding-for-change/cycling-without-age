import { authClient } from "@/lib/auth-client";
import { sendCode, verifyCode } from "./one-time-code";

jest.mock("@/lib/auth-client", () => ({
  authClient: {
    emailOtp: { sendVerificationOtp: jest.fn() },
    phoneNumber: { sendOtp: jest.fn(), verify: jest.fn() },
    signIn: { emailOtp: jest.fn() },
  },
}));

const sendEmail = authClient.emailOtp.sendVerificationOtp as jest.Mock;
const sendSms = authClient.phoneNumber.sendOtp as jest.Mock;
const verifyEmail = authClient.signIn.emailOtp as jest.Mock;
const verifySms = authClient.phoneNumber.verify as jest.Mock;

const email = { channel: "email", identifier: "ada@example.com" } as const;
const phone = { channel: "phone", identifier: "+491701234567" } as const;
const signal = new AbortController().signal;

beforeEach(() => {
  jest.clearAllMocks();
  for (const request of [sendEmail, sendSms, verifyEmail, verifySms])
    request.mockResolvedValue({ data: {}, error: null });
});

describe("sendCode", () => {
  it("sends an email code with the attempt's signal", async () => {
    expect(await sendCode(email, signal)).toBeNull();
    expect(sendEmail).toHaveBeenCalledWith({
      email: "ada@example.com",
      type: "sign-in",
      fetchOptions: { signal },
    });
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("sends a text message code with the attempt's signal", async () => {
    expect(await sendCode(phone, signal)).toBeNull();
    expect(sendSms).toHaveBeenCalledWith({
      phoneNumber: "+491701234567",
      fetchOptions: { signal },
    });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("reports the status a refused request failed with", async () => {
    sendEmail.mockResolvedValue({ data: null, error: { status: 429 } });

    expect(await sendCode(email, signal)).toEqual({ status: 429 });
  });
});

describe("verifyCode", () => {
  it("signs in by email with the attempt's signal", async () => {
    expect(await verifyCode(email, "123456", signal)).toBeNull();
    expect(verifyEmail).toHaveBeenCalledWith({
      email: "ada@example.com",
      otp: "123456",
      fetchOptions: { signal },
    });
  });

  it("signs in by phone with the attempt's signal", async () => {
    expect(await verifyCode(phone, "123456", signal)).toBeNull();
    expect(verifySms).toHaveBeenCalledWith({
      phoneNumber: "+491701234567",
      code: "123456",
      fetchOptions: { signal },
    });
  });

  it("reports a wrong code", async () => {
    verifyEmail.mockResolvedValue({ data: null, error: { status: 400 } });

    expect(await verifyCode(email, "000000", signal)).toEqual({ status: 400 });
  });

  it("reports status 0 when the request never got an answer, aborted or offline", async () => {
    verifySms.mockRejectedValue(new DOMException("aborted", "AbortError"));

    expect(await verifyCode(phone, "123456", signal)).toEqual({ status: 0 });
  });
});
