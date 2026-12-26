import { Suspense } from "react";
import { EmbedPageShell } from "./_components/embed-page-shell";
import { ResultsSkeleton } from "./_components/skeletons";
import { Unavailable } from "./_components/unavailable";

export default function EmbedNotFound() {
  return (
    <EmbedPageShell>
      <Suspense fallback={<ResultsSkeleton />}>
        <Unavailable />
      </Suspense>
    </EmbedPageShell>
  );
}
