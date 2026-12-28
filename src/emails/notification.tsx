import { Button, Link, Section, Text } from "@react-email/components";
import { brand } from "@/lib/brand";
import type { Locale } from "@/lib/i18n/locales";
import { EmailLayout } from "./layout";

export type NotificationMessage = {
  subject: string;
  preview?: string;
  heading: string;
  body: string;
  note?: { heading: string; text: string } | null;
  steps?: { heading?: string; items: string[] } | null;
  /** Asks the reader to answer for this seat; the links are signed as the mail is sent. */
  answer?: {
    entryId: string;
    prompt: string;
    accept: string;
    decline: string;
  } | null;
  cta: string;
  footer: string;
};

export type AnswerLinks = { accept: string; decline: string };

export function NotificationEmail({
  locale,
  message,
  href,
  answerLinks = null,
}: {
  locale: Locale;
  message: NotificationMessage;
  href: string;
  answerLinks?: AnswerLinks | null;
}) {
  return (
    <EmailLayout
      locale={locale}
      preview={message.preview ?? message.heading}
      footer={message.footer}
    >
      <Text style={styles.heading}>{message.heading}</Text>
      <Text style={styles.text}>{message.body}</Text>

      {message.note ? (
        <Section style={styles.card}>
          <Text style={styles.cardHeading}>{message.note.heading}</Text>
          <Text style={styles.note}>{message.note.text}</Text>
        </Section>
      ) : null}

      <Steps steps={message.steps} />

      {message.answer && answerLinks ? (
        <>
          <Text style={styles.prompt}>{message.answer.prompt}</Text>
          <Button
            href={answerLinks.accept}
            style={styles.button}
          >
            {message.answer.accept}
          </Button>
          <Button
            href={answerLinks.decline}
            style={styles.secondButton}
          >
            {message.answer.decline}
          </Button>
          <Text style={styles.textLinkRow}>
            <Link
              href={href}
              style={styles.textLink}
            >
              {message.cta}
            </Link>
          </Text>
        </>
      ) : (
        <Button
          href={href}
          style={styles.button}
        >
          {message.cta}
        </Button>
      )}
    </EmailLayout>
  );
}

function Steps({ steps }: { steps: NotificationMessage["steps"] }) {
  if (!steps || steps.items.length === 0) return null;
  return (
    <Section style={styles.stepCard}>
      {steps.heading ? (
        <Text style={styles.stepCardHeading}>{steps.heading}</Text>
      ) : null}
      {steps.items.map((line, index) => (
        <Text
          key={line}
          style={styles.step}
        >
          {steps.items.length > 1 ? (
            <span style={styles.number}>{index + 1}</span>
          ) : null}
          {line}
        </Text>
      ))}
    </Section>
  );
}

const card = {
  backgroundColor: brand.canvasDeep,
  border: `1px solid ${brand.line}`,
  borderRadius: brand.radiusCover,
  margin: "24px 0",
  padding: "20px",
};

const cardHeading = {
  color: brand.ink,
  fontSize: "13px",
  fontWeight: 700,
  letterSpacing: "0.06em",
  margin: "0 0 10px",
  textTransform: "uppercase" as const,
};

const button = {
  borderRadius: "999px",
  display: "block",
  fontSize: "15px",
  fontWeight: 600,
  padding: "14px 24px",
  textAlign: "center" as const,
  textDecoration: "none",
};

const styles = {
  heading: {
    color: brand.ink,
    fontSize: "22px",
    fontWeight: 700,
    letterSpacing: "-0.01em",
    lineHeight: "30px",
    margin: "0 0 12px",
  },
  text: {
    color: brand.inkSoft,
    fontSize: "15px",
    lineHeight: "24px",
    margin: "0 0 16px",
  },
  card,
  cardHeading,
  note: {
    color: brand.ink,
    fontSize: "15px",
    lineHeight: "24px",
    margin: 0,
    whiteSpace: "pre-wrap" as const,
  },
  stepCard: { ...card, padding: "20px 20px 8px" },
  stepCardHeading: { ...cardHeading, margin: "0 0 14px" },
  step: {
    color: brand.ink,
    fontSize: "15px",
    lineHeight: "24px",
    margin: "0 0 14px",
  },
  number: {
    backgroundColor: brand.mint,
    borderRadius: "999px",
    color: brand.ink,
    display: "inline-block",
    fontSize: "13px",
    fontWeight: 700,
    height: "22px",
    lineHeight: "22px",
    marginRight: "10px",
    textAlign: "center" as const,
    width: "22px",
  },
  button: { ...button, backgroundColor: brand.red, color: "#ffffff" },
  secondButton: {
    ...button,
    border: `1px solid ${brand.ink}`,
    color: brand.ink,
    marginTop: "12px",
    padding: "13px 23px",
  },
  prompt: {
    color: brand.ink,
    fontSize: "15px",
    fontWeight: 600,
    lineHeight: "24px",
    margin: "0 0 16px",
  },
  textLinkRow: { margin: "20px 0 0", textAlign: "center" as const },
  textLink: {
    color: brand.ink,
    fontSize: "15px",
    textDecoration: "underline",
  },
};
