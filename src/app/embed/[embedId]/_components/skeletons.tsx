import { Skeleton } from "@/components/ui/skeleton";

export function ResultsSkeleton() {
  return (
    <div
      data-embed-skeleton
      aria-hidden
      className="grid gap-3"
    >
      {["a", "b", "c", "d"].map((key) => (
        <div
          key={key}
          className="flex items-start gap-4 rounded-2xl border border-line p-4"
        >
          <Skeleton className="size-14 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmbedListSkeleton() {
  return (
    <div
      data-embed-skeleton
      aria-hidden
      className="flex flex-col gap-4"
    >
      <Skeleton className="h-7 w-56 max-w-full" />
      <div className="flex flex-col gap-3">
        <div className="flex justify-between gap-3">
          <Skeleton className="h-10 w-44 flex-1 rounded-xl @min-[30rem]:flex-none" />
          <Skeleton className="h-10 w-26.5 @min-[30rem]:w-31 rounded-xl" />
        </div>
        <Skeleton className="h-10 w-full" />
        <div className="flex gap-2 @min-[30rem]:hidden">
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-10 w-28" />
        </div>
      </div>
      <ResultsSkeleton />
    </div>
  );
}

export function EmbedDetailSkeleton() {
  return (
    <div
      data-embed-skeleton
      aria-hidden
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-11 w-28" />
      <div className="grid grid-cols-1 items-start gap-5 @min-[40rem]:grid-cols-2 @min-[40rem]:gap-8">
        <Skeleton className="aspect-4/3 w-full rounded-2xl" />
        <div className="flex flex-col gap-5">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
