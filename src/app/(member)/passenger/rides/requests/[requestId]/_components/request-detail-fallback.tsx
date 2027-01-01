import {
  DetailLead,
  DetailLayout,
} from "../../../../../_components/ride-detail/detail-layout";
import { Skeleton } from "@/components/ui/skeleton";

export function RequestDetailFallback() {
  return (
    <>
      <DetailLayout
        media={
          <Skeleton className="aspect-2/1 w-full rounded-2xl desktop:aspect-auto desktop:h-full" />
        }
      >
        <DetailLead>
          <header className="flex flex-col gap-1.25">
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-32" />
          </header>
          <Skeleton className="h-16 w-full rounded-2xl" />
        </DetailLead>
        <section className="flex flex-col gap-4">
          <Skeleton className="h-5 w-24" />
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="flex items-center gap-3"
            >
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <Skeleton className="h-5 w-40" />
            </div>
          ))}
        </section>
        <Skeleton className="h-12 w-full rounded-full sm:w-48" />
      </DetailLayout>
    </>
  );
}
