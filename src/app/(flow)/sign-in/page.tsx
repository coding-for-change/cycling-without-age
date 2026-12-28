import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, readNextPath } from "@/lib/auth-guards";
import { readJoinPreset } from "@/lib/join-preset";
import { resolveDestination } from "@/use-cases/onboarding-progress";
import { getDictionary, getLocale } from "@/lib/i18n";
import { resolveLocale } from "@/lib/format";
import { first, type SearchParams } from "@/lib/search-params";
import { defaultCountryFor } from "@/lib/identity";
import { isAppleSignInConfigured } from "@/lib/apple";
import { googleCredentials } from "@/lib/google";
import { isNativeUserAgent } from "@/lib/native/user-agent";
import { legalLinks } from "@/lib/legal";
import { guidesLink } from "@/lib/docs-auth";
import { LegalLinks } from "@/components/legal-links";
import { SUSPENDED_CODE } from "./_components/suspended";
import { IdentifierStep } from "./_components/identifier-step";
import { StepSkeleton } from "../_components/step";
import { StepTransition } from "../_components/step-transition";

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <StepTransition>
      <Suspense fallback={<StepSkeleton />}>
        <Identifier searchParams={searchParams} />
      </Suspense>
    </StepTransition>
  );
}

/* The notation locale carries a region (`de-DE` → DE), which is enough to open
   the phone field on the right country prefix without asking. Resolved here on
   the server; reading navigator.language during render would disagree with it. */
async function Identifier({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // Someone already signed in has no business on a sign-in screen — reaching it
  // by back button or a stale bookmark forwards them to wherever they belong.
  // Only this exact route: `/sign-in/code` and `/sign-in/role` are steps of the
  // flow and a session is expected there.
  const session = await getSession();
  if (session) {
    const [preset, next] = await Promise.all([
      readJoinPreset(),
      readNextPath(),
    ]);
    redirect(await resolveDestination(session, preset, next));
  }

  const [dict, language, head, { error }] = await Promise.all([
    getDictionary(),
    getLocale(),
    headers(),
    searchParams,
  ]);
  const locale = resolveLocale(head.get("accept-language"));

  return (
    <IdentifierStep
      strings={dict.signIn.identifier}
      common={dict.common}
      suspended={first(error) === SUSPENDED_CODE}
      language={language}
      defaultCountry={defaultCountryFor(locale)}
      google={googleCredentials?.clientIds ?? null}
      inApp={isNativeUserAgent(head.get("user-agent"))}
      appleEnabled={isAppleSignInConfigured()}
      legal={
        <LegalLinks
          label={dict.legal.label}
          links={[
            ...legalLinks(dict.legal.documents),
            guidesLink(dict.legal.help, language),
          ]}
          className="pt-1"
        />
      }
    />
  );
}
