import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { verifyProviderIdToken } from "better-auth/oauth2";
import { apple } from "better-auth/social-providers";
import {
  admin,
  customSession,
  emailOTP,
  organization,
  phoneNumber,
} from "better-auth/plugins";
import { adminAc, userAc } from "better-auth/plugins/admin/access";
import { memberAc as orgMemberAc } from "better-auth/plugins/organization/access";
import { passkey } from "@better-auth/passkey";
import { prisma } from "@/lib/prisma";
import { APP_URL } from "@/lib/app-url";
import {
  APPLE_ID_URL,
  appleCredentials,
  appleProviderOptions,
  type AppleCredentials,
} from "@/lib/apple";
import { createElement } from "react";
import { sendMail } from "@/lib/mailer";
import { getLocale } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import { getEmailStrings } from "@/emails/strings";
import { OtpEmail } from "@/emails/otp";
import { sendSms } from "@/lib/sms";
import { phoneTempEmail } from "@/lib/identity";
import { buildSessionAccess } from "@/use-cases/build-session-access";
import { profile } from "@/features/profile";
import { ORG_NAME } from "@/lib/brand";
import { authEventKind } from "@/lib/auth-events";
import { isBlockedOverHttp } from "@/lib/auth-blocked-paths";
import { expireAccess, expirePasskeys } from "@/lib/cache-tags";
import { logDomainEvent } from "@/lib/observability/logger";
import { authLog } from "@/lib/observability/auth-log";
import { web } from "@/lib/observability/metrics";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

const devTrustedOrigins =
  process.env.NODE_ENV === "production"
    ? []
    : [
        "http://192.168.*.*:3000",
        "http://10.*.*.*:3000",
        ...(process.env.DEV_TRUSTED_ORIGINS ?? "")
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean),
      ];

// The org plugin's REST endpoints bypass the facades, so every role gets the
// empty member statement set and role changes only happen via withRoles.
export const organizationRoles = {
  admin: orgMemberAc,
  pilot: orgMemberAc,
  passenger: orgMemberAc,
};

// Android passkeys report the app signature (`android:apk-key-hash:…`) as
// their origin, not the site. Naming any origin here replaces the request's
// Origin header for every check, so the site's own origin comes along.
const passkeyOrigins = (process.env.PASSKEY_ANDROID_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const PASSKEY_WRITES = new Set([
  "/passkey/verify-registration",
  "/passkey/delete-passkey",
]);

const PASSKEY_SIGN_IN = "/passkey/verify-authentication";

const ACCESS_WRITES = new Set([
  "/organization/leave",
  "/organization/remove-member",
  "/organization/update-member-role",
  "/organization/add-member",
  "/organization/accept-invitation",
  "/organization/delete",
]);

const bodyId = (body: unknown, key: string) => {
  const value = (body as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === "string" ? value : null;
};

type EndpointContext = Parameters<typeof verifyProviderIdToken>[3];

const appleWithRawNonce = (credentials: AppleCredentials) => {
  const betterAuthApple = apple(appleProviderOptions(credentials));
  return appleProviderOptions(
    credentials,
    (token, nonce, context?: EndpointContext) =>
      verifyProviderIdToken(betterAuthApple, token, nonce, context),
  );
};

export const auth = betterAuth({
  appName: ORG_NAME,
  logger: { log: authLog },
  database: prismaAdapter(prisma, { provider: "mysql" }),
  // Apple returns from its sign-in page with a POST from its own origin.
  trustedOrigins: [
    ...(appleCredentials ? [APPLE_ID_URL] : []),
    ...devTrustedOrigins,
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 90,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60, strategy: "jwe" },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (isBlockedOverHttp(ctx.path, Boolean(ctx.request)))
        throw new APIError("NOT_FOUND");
    }),
    after: createAuthMiddleware(async (ctx) => {
      const failed = ctx.context.returned instanceof APIError;
      web.authEvents.inc({
        kind: authEventKind(ctx.path),
        outcome: failed ? "failure" : "success",
      });
      if (failed) return;

      const opened = ctx.context.newSession;
      if (ctx.path === PASSKEY_SIGN_IN && opened)
        await profile.markSessionPasskeyVerified(opened.session.id);

      const session = ctx.context.session;
      if (PASSKEY_WRITES.has(ctx.path) && session)
        expirePasskeys(session.user.id);
      if (ACCESS_WRITES.has(ctx.path))
        expireAccess({
          userIds: [session?.user.id, bodyId(ctx.body, "userId")],
          chapterIds: [
            bodyId(ctx.body, "organizationId"),
            session?.session.activeOrganizationId ?? null,
          ].filter((id): id is string => Boolean(id)),
        });
    }),
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          logDomainEvent({ type: "user.created", actorUserId: user.id });
          web.authEvents.inc({ kind: "user_created", outcome: "success" });
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    customRules: {
      "/email-otp/send-verification-otp": { window: 60, max: 3 },
      "/phone-number/send-otp": { window: 60, max: 3 },
    },
  },
  socialProviders: {
    ...(googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        }
      : {}),
    ...(appleCredentials ? { apple: appleWithRawNonce(appleCredentials) } : {}),
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      sendVerificationOTP: async ({ email, otp }) => {
        const locale = await getLocale();
        const strings = getEmailStrings(locale).otp;
        await sendMail({
          to: email,
          subject: formatMessage(strings.subject, { otp }, locale),
          text: `${strings.heading}: ${otp}. ${strings.expiry}`,
          react: createElement(OtpEmail, { locale, otp, strings }),
        });
      },
    }),
    phoneNumber({
      otpLength: 6,
      expiresIn: 60 * 10,
      sendOTP: async ({ phoneNumber: to, code }) => {
        await sendSms(to, `Your Cycling Without Age code is ${code}.`);
      },
      signUpOnVerification: { getTempEmail: phoneTempEmail },
    }),
    passkey({
      rpName: ORG_NAME,
      ...(passkeyOrigins.length > 0
        ? { origin: [new URL(APP_URL).origin, ...passkeyOrigins] }
        : {}),
    }),
    admin({
      adminRoles: ["superadmin"],
      roles: { superadmin: adminAc, user: userAc },
    }),
    organization({
      allowUserToCreateOrganization: false,
      roles: organizationRoles,
      schema: {
        organization: {
          additionalFields: {
            countryId: { type: "string", required: true, input: false },
            city: { type: "string", required: true, input: false },
            latitude: { type: "number", required: true, input: false },
            longitude: { type: "number", required: true, input: false },
            timeZone: { type: "string", required: true, input: false },
          },
        },
      },
    }),
    customSession(async ({ user, session }) => ({
      user,
      session,
      access: await buildSessionAccess(
        user.id,
        (user as { role?: string }).role ?? null,
      ),
    })),
    nextCookies(),
  ],
});
