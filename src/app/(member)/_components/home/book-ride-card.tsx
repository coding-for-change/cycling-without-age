import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function BookRideCard({
  title,
  body,
  action,
  href,
  hint,
}: {
  title: string;
  body: string;
  action: string;
  href: string;
  hint?: string;
}) {
  return (
    <section className="flex flex-col gap-5 overflow-hidden rounded-2xl bg-mint-tint p-5 desktop:flex-row-reverse desktop:items-center desktop:justify-between desktop:gap-12 desktop:p-10">
      <Image
        src="/illustrations/trishaw-ride.svg"
        alt=""
        width={440}
        height={326}
        className="w-72 max-w-full self-center desktop:w-96 desktop:shrink-0 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-4 motion-safe:duration-700"
      />
      <div className="flex flex-col gap-5 desktop:max-w-xl">
        <div className="flex flex-col gap-1.25">
          <h2 className="text-xl tracking-tight desktop:text-2xl">{title}</h2>
          <p className="text-ink-soft">{body}</p>
        </div>
        <div className="flex flex-col gap-3">
          <Button
            asChild
            variant="brand"
            size="hero"
            className="desktop:w-fit desktop:px-12"
          >
            <Link
              href={href}
              transitionTypes={["push"]}
            >
              {action}
            </Link>
          </Button>
          {hint ? <p className="text-sm text-ink-soft">{hint}</p> : null}
        </div>
      </div>
    </section>
  );
}
