import type { ReactNode } from "react";

export function EmbedPageShell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4">
      {children}
    </main>
  );
}
