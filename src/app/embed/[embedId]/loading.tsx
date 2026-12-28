import { EmbedPageShell } from "./_components/embed-page-shell";
import { EmbedListSkeleton } from "./_components/skeletons";

export default function Loading() {
  return (
    <EmbedPageShell>
      <EmbedListSkeleton />
    </EmbedPageShell>
  );
}
