import {
  DetailLead,
  DetailLayout,
} from "../../../../_components/ride-detail/detail-layout";
import { Skeleton } from "@/components/ui/skeleton";

export function PilotRideFallback() {
  return (
    <>
      <DetailLayout
        media={
          <Skeleton className="aspect-2/1 w-full rounded-2xl desktop:aspect-auto desktop:h-full" />
        }
      >
        <DetailLead>
          <header className="flex flex-col gap-1.25">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
          </header>
        </DetailLead>
        <section className="flex flex-col gap-4">
          <Skeleton className="h-5 w-24" />
          {[0, 1].map((row) => (
            <div
              key={row}
              className="flex items-center gap-3"
            >
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <Skeleton className="h-5 w-40" />
            </div>
          ))}
        </section>
        <section className="flex flex-col gap-3 border-t border-line pt-5">
          <Skeleton className="h-5 w-20" />
          <div className="flex items-start gap-3 rounded-2xl border border-line p-4">
            <Skeleton className="size-16 shrink-0 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
        </section>
        <section className="flex flex-col gap-3 border-t border-line pt-5">
          <Skeleton className="h-5 w-28" />
          {[0, 1].map((row) => (
            <div
              key={row}
              className="flex items-center gap-3"
            >
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <Skeleton className="h-5 w-32" />
            </div>
          ))}
        </section>
      </DetailLayout>
    </>
  );
}
