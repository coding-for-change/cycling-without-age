import type { ReactNode } from "react";

export function DetailLayout({
  media,
  children,
}: {
  media?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="contents desktop:grid desktop:items-start desktop:gap-x-10 desktop:text-sm desktop:has-[>[data-detail-media]>*]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] desktop:[&_[data-size=hero]]:h-10 desktop:[&_[data-size=hero]]:w-fit desktop:[&_[data-size=hero]]:px-8 desktop:[&_[data-size=hero]]:text-sm desktop:[&_[data-variant][data-size]]:min-h-9 desktop:[&_h1]:text-2xl desktop:[&_h2]:text-sm">
      <div
        data-detail-media
        className="contents desktop:sticky desktop:top-20 desktop:block desktop:h-[calc(100dvh-7.5rem)] desktop:min-w-0 desktop:empty:hidden"
      >
        {media}
      </div>
      <div className="contents desktop:flex desktop:min-w-0 desktop:flex-col desktop:gap-6">
        {children}
      </div>
    </div>
  );
}

export function DetailLead({
  children,
  active = true,
}: {
  children: ReactNode;
  active?: boolean;
}) {
  if (!active) return children;
  return (
    <div className="contents *:-order-1 desktop:*:order-none">{children}</div>
  );
}
