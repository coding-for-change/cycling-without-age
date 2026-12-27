import { MessagesSquare } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import type { ChatListStrings } from "./strings";

export const chatIllustration = (
  name: "no-conversations" | "no-results" | "select-conversation",
) => `/illustrations/chat/${name}.svg`;

export function ChatEmptyPane({ strings }: { strings: ChatListStrings }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-6">
      <EmptyState
        icon={MessagesSquare}
        illustration={chatIllustration("select-conversation")}
        title={strings.pane.title}
        className="border-none"
      >
        {strings.pane.body}
      </EmptyState>
    </div>
  );
}
