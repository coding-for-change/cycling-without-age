import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChapterContact } from "@/lib/chapter-contact";
import type { Locale } from "@/lib/format";
import { formatMessage } from "@/lib/i18n/format";
import { formatPhone } from "@/lib/identity";

export function ChapterPhone({
  contact,
  call,
  words,
}: {
  contact: ChapterContact | null;
  call: string;
  words: Locale;
}) {
  if (!contact) return null;
  return (
    <Button
      asChild
      variant="outline"
      className="h-auto min-h-11 w-full justify-start rounded-full border-line px-4 sm:w-fit"
    >
      <a
        href={`tel:${contact.phoneNumber.replace(/[^\d+]/g, "")}`}
        aria-label={formatMessage(call, { name: contact.name }, words)}
      >
        <Phone aria-hidden />
        <span className="truncate font-medium">{contact.name}</span>
        <span className="text-ink-soft tabular-nums">
          {formatPhone(contact.phoneNumber)}
        </span>
      </a>
    </Button>
  );
}
