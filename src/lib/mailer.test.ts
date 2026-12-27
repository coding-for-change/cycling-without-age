const send = jest.fn();

jest.mock("resend", () => ({
  Resend: jest.fn(() => ({ emails: { send } })),
}));
jest.mock("@/lib/observability/logger", () => ({
  devConsole: { info: jest.fn() },
}));
jest.mock("@react-email/components", () => ({
  render: jest.fn(async () => "<p>Hej Bo</p>"),
}));

const ORIGINAL_ENV = process.env;

const loadMailer = async () => {
  let mailer!: typeof import("@/lib/mailer");
  await jest.isolateModulesAsync(async () => {
    mailer = await import("@/lib/mailer");
  });
  return mailer;
};

const answer = (
  error: Record<string, unknown> | null,
  headers?: Record<string, string>,
) => send.mockResolvedValue({ data: null, error, headers });

const message = { to: "p@example.com", subject: "Hello", text: "Hi" };

beforeEach(() => {
  jest.clearAllMocks();
  process.env = {
    ...ORIGINAL_ENV,
    NODE_ENV: "production",
    RESEND_API_KEY: "re_test",
    EMAIL_FROM: "hej@cyclingwithoutage.test",
  };
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe("sendMail against Resend", () => {
  it("returns quietly when Resend accepted the mail", async () => {
    answer(null);
    const { sendMail } = await loadMailer();

    await expect(sendMail(message)).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: "p@example.com" }),
    );
  });

  it("renders the React part to HTML itself so Resend never has to", async () => {
    answer(null);
    const { sendMail } = await loadMailer();
    const { createElement } = await import("react");

    await sendMail({ ...message, react: createElement("p", null, "Hej Bo") });

    const payload = send.mock.calls[0][0];
    expect(payload.html).toContain("Hej Bo");
    expect(payload).not.toHaveProperty("react");
  });

  it("passes an attachment through as bytes with its type", async () => {
    answer(null);
    const { sendMail } = await loadMailer();

    await sendMail({
      ...message,
      attachments: [
        {
          filename: "ride.ics",
          content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n",
          contentType: "text/calendar; charset=utf-8; method=PUBLISH",
        },
      ],
    });

    const [attachment] = send.mock.calls[0][0].attachments;
    expect(attachment.filename).toBe("ride.ics");
    expect(attachment.contentType).toBe(
      "text/calendar; charset=utf-8; method=PUBLISH",
    );
    expect(Buffer.from(attachment.content).toString("utf8")).toBe(
      "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n",
    );
  });

  it("sends no attachments field for a mail without any", async () => {
    answer(null);
    const { sendMail } = await loadMailer();

    await sendMail(message);

    expect(send.mock.calls[0][0]).not.toHaveProperty("attachments");
  });

  it("reads the wait out of retry-after when Resend throttles", async () => {
    answer(
      { name: "rate_limit_exceeded", message: "Too many requests" },
      { "retry-after": "3", "ratelimit-reset": "9" },
    );
    const { sendMail, MailRateLimitedError } = await loadMailer();

    const error = await sendMail(message).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MailRateLimitedError);
    expect(
      (error as InstanceType<typeof MailRateLimitedError>).retryAfterMs,
    ).toBe(3_000);
  });

  it("caps the wait at a minute however long Resend asks for", async () => {
    answer(
      { name: "rate_limit_exceeded", message: "Too many requests" },
      { "retry-after": "3600" },
    );
    const { sendMail, MailRateLimitedError } = await loadMailer();

    const error = await sendMail(message).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MailRateLimitedError);
    expect(
      (error as InstanceType<typeof MailRateLimitedError>).retryAfterMs,
    ).toBe(60_000);
  });

  it("falls back to ratelimit-reset when retry-after is missing", async () => {
    answer(
      { name: "rate_limit_exceeded", message: "Too many requests" },
      {
        "ratelimit-reset": "5",
      },
    );
    const { sendMail, MailRateLimitedError } = await loadMailer();

    const error = await sendMail(message).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MailRateLimitedError);
    expect(
      (error as InstanceType<typeof MailRateLimitedError>).retryAfterMs,
    ).toBe(5_000);
  });

  it("waits a second when Resend names no window at all", async () => {
    answer({ name: "unknown", statusCode: 429, message: "Slow down" });
    const { sendMail, MailRateLimitedError } = await loadMailer();

    const error = await sendMail(message).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MailRateLimitedError);
    expect(
      (error as InstanceType<typeof MailRateLimitedError>).retryAfterMs,
    ).toBe(1_000);
  });

  it("leaves every other Resend error a plain Error", async () => {
    answer({ name: "validation_error", message: "from is not verified" });
    const { sendMail, MailRateLimitedError } = await loadMailer();

    const error = await sendMail(message).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(MailRateLimitedError);
    expect((error as Error).message).toContain("from is not verified");
  });

  it("refuses to send with no API key rather than dropping the mail", async () => {
    process.env.RESEND_API_KEY = "";
    const { sendMail } = await loadMailer();

    await expect(sendMail(message)).rejects.toThrow("RESEND_API_KEY is unset");
  });
});

describe("sendMail outside production", () => {
  it("goes to Mailpit and never touches Resend", async () => {
    process.env = { ...process.env, NODE_ENV: "development" };
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    global.fetch = fetchMock as unknown as typeof fetch;
    jest.spyOn(console, "info").mockImplementation(() => {});

    const { sendMail } = await loadMailer();
    await sendMail(message);

    expect(send).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8026/api/v1/send",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("carries a reply-to into the Mailpit body, and omits it when there is none", async () => {
    process.env = { ...process.env, NODE_ENV: "development" };
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    global.fetch = fetchMock as unknown as typeof fetch;
    jest.spyOn(console, "info").mockImplementation(() => {});

    const { sendMail } = await loadMailer();
    await sendMail({ ...message, replyTo: "hej@muenchen.example" });
    await sendMail(message);

    const bodies = fetchMock.mock.calls.map(
      ([, init]: [string, { body: string }]) => JSON.parse(init.body),
    );
    expect(bodies[0].ReplyTo).toEqual([{ Email: "hej@muenchen.example" }]);
    expect(bodies[1].ReplyTo).toBeUndefined();
  });
});

describe("sendMail against Mailpit", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    process.env = {
      ...process.env,
      NODE_ENV: "development",
      MAILPIT_URL: "http://mailpit.test",
    };
    fetchMock.mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("hands each attachment to Mailpit base64-encoded", async () => {
    const { sendMail } = await loadMailer();

    await sendMail({
      ...message,
      attachments: [
        {
          filename: "ride.ics",
          content: "Kaffee ☕",
          contentType: "text/calendar",
        },
      ],
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.Attachments).toEqual([
      {
        Filename: "ride.ics",
        ContentType: "text/calendar",
        Content: Buffer.from("Kaffee ☕", "utf8").toString("base64"),
      },
    ]);
  });
});

describe("sendMail in a production build", () => {
  const fetchMock = jest.fn();
  const sandbox = {
    NEXT_PUBLIC_TRANSLATOR_MODE: "1",
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: "staging",
    SENTRY_ENVIRONMENT: "staging",
    MAILPIT_URL: "http://mailpit.test/mailpit",
  };

  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;
    answer(null);
  });

  it("delivers to Mailpit in the translation sandbox, never to Resend", async () => {
    process.env = { ...process.env, ...sandbox };
    const { sendMail } = await loadMailer();

    await sendMail(message);

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://mailpit.test/mailpit/api/v1/send",
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses to send in the sandbox when no Mailpit is configured", async () => {
    process.env = {
      ...process.env,
      ...sandbox,
      MAILPIT_URL: undefined,
      RESEND_API_KEY: undefined,
    };
    const { sendMail } = await loadMailer();

    await expect(sendMail(message)).rejects.toThrow(/RESEND_API_KEY/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["the server runs as production", { SENTRY_ENVIRONMENT: "production" }],
    [
      "the build is a production build",
      { NEXT_PUBLIC_SENTRY_ENVIRONMENT: "production" },
    ],
    ["translator mode was not built in", { NEXT_PUBLIC_TRANSLATOR_MODE: "" }],
  ])("ignores MAILPIT_URL when %s", async (_, override) => {
    process.env = { ...process.env, ...sandbox, ...override };
    const { sendMail } = await loadMailer();

    await sendMail(message);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalled();
  });
});
