import { legal } from "@/features/legal";
import { editionLine } from "@/lib/legal";
import { OnboardingStepPage } from "../_components/step-page";
import { TermsStep } from "../_components/terms-step";
import { getNotationLocale } from "@/lib/i18n";

export default function TermsPage() {
  return (
    <OnboardingStepPage
      step="terms"
      render={async ({ termsAcceptedBefore, dict, locale }) => {
        const notation = await getNotationLocale();
        const { updated, first, ...strings } = dict.termsStep;
        return (
          <TermsStep
            strings={{
              ...strings,
              ...(termsAcceptedBefore ? updated : first),
              privacy: dict.consent.privacy,
              termsOfUse: dict.consent.termsOfUse,
              error: dict.consent.error,
              edition: editionLine(
                dict.legal.edition,
                legal.editionOf("terms"),
                notation,
                locale,
              ),
            }}
            continueLabel={dict.common.continue}
          />
        );
      }}
    />
  );
}
