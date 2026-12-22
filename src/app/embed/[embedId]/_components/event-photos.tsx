import { PartyPopper } from "lucide-react";
import { FileImage } from "@/features/fleet/components/file-image";

export function EventPhotos({
  photoIds,
  title,
}: {
  photoIds: string[];
  title: string;
}) {
  if (!photoIds.length)
    return (
      <div
        aria-hidden
        className="flex aspect-3/1 items-center justify-center rounded-2xl bg-mint-tint text-mint-ink @min-[40rem]:aspect-4/3"
      >
        <PartyPopper className="size-10" />
      </div>
    );

  return (
    <div className="flex min-w-0 snap-x snap-mandatory gap-1.25 overflow-x-auto rounded-2xl">
      {photoIds.map((photoId, index) => (
        <FileImage
          key={photoId}
          fileId={photoId}
          alt={title}
          loading={index === 0 ? "eager" : "lazy"}
          className="aspect-4/3 w-full shrink-0 snap-center rounded-2xl"
        />
      ))}
    </div>
  );
}
