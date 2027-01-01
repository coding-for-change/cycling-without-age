import { EmbedPageShell } from "../../_components/embed-page-shell";
import { EmbedDetailSkeleton } from "../../_components/skeletons";

export default function Loading() {
  return (
    <EmbedPageShell>
      <EmbedDetailSkeleton />
    </EmbedPageShell>
  );
}
