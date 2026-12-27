import { sendMail } from "@/lib/mailer";
import { isTranslatorMode } from "@/lib/i18n/translator-mode";
import { sendSms } from "./index";
import { routes } from "./routes";
import type { SmsProvider } from "./types";

jest.mock("@/lib/mailer", () => ({ sendMail: jest.fn() }));
jest.mock("@/lib/i18n/translator-mode", () => ({
  isTranslatorMode: jest.fn(() => false),
}));

const translatorMode = isTranslatorMode as jest.Mock;

describe("provider routing", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "",
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    process.env.GATEWAYAPI_TOKEN = "test-token";
    for (const key of Object.keys(routes)) delete routes[key];
  });

  const spy = (): jest.Mock & SmsProvider =>
    jest.fn().mockResolvedValue(undefined);

  it("falls back to GatewayAPI for unrouted country codes", async () => {
    await sendSms("+4512345678", "code 123456");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://gatewayapi.com/rest/mtsms");
    expect(init.headers.Authorization).toBe("Token test-token");
    expect(JSON.parse(init.body)).toEqual({
      sender: "CyclingWA",
      message: "code 123456",
      recipients: [{ msisdn: "4512345678" }],
    });
  });

  it("routes to the provider registered for the country code", async () => {
    const twilio = spy();
    routes["1"] = twilio;

    await sendSms("+1 555 123 4567", "code 123456");

    expect(twilio).toHaveBeenCalledWith("15551234567", "code 123456");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("prefers the longest matching country code", async () => {
    const oneDigit = spy();
    const threeDigit = spy();
    routes["3"] = oneDigit;
    routes["354"] = threeDigit;

    await sendSms("+3541234567", "code 123456");

    expect(threeDigit).toHaveBeenCalled();
    expect(oneDigit).not.toHaveBeenCalled();
  });

  it("leaves other country codes on their own route", async () => {
    const twilio = spy();
    routes["1"] = twilio;

    await sendSms("+491701234567", "code 123456");

    expect(twilio).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalled();
  });

  describe("in the translation sandbox", () => {
    beforeEach(() => translatorMode.mockReturnValue(true));
    afterEach(() => translatorMode.mockReturnValue(false));

    it("puts the text in the mail inbox and never calls a provider", async () => {
      const twilio = spy();
      routes["1"] = twilio;

      await sendSms("+4512345678", "code 123456");
      await sendSms("+1 555 123 4567", "code 654321");

      expect(sendMail).toHaveBeenCalledWith({
        to: "4512345678@sms.cwa.local",
        subject: "SMS +4512345678",
        text: "code 123456",
      });
      expect(sendMail).toHaveBeenCalledTimes(2);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(twilio).not.toHaveBeenCalled();
    });
  });
});
