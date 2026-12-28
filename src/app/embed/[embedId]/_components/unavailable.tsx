import { CalendarX2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { embedWords } from "../_lib/words";

export async function Unavailable() {
  const { dict, language } = await embedWords(null);
  const strings = dict.embed.unavailable;
  return (
    <div lang={language}>
      <EmptyState
        icon={CalendarX2}
        title={strings.title}
        action={
          <Button
            asChild
            variant="outline"
            className="h-11 px-5"
          >
            <a
              href="/"
              target="_blank"
              rel="noopener"
            >
              {strings.open}
            </a>
          </Button>
        }
      >
        {strings.description}
      </EmptyState>
    </div>
  );
}
