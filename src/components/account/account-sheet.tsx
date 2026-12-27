"use client";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { SaveStatus } from "@/components/save-status";
import { useEdgeSwipe } from "@/hooks/use-edge-swipe";
import { nativePlatform } from "@/lib/native/platform";
import { LegalDocumentPane } from "./legal-document-pane";
import { PerspectiveRow } from "./perspective-row";
import { ProfileHeader } from "./profile-header";
import { accountSections, AccountSectionBody, sectionTitle } from "./sections";
import { profileHref, type AccountChromeProps } from "./types";

export function AccountSheet({
  data,
  activePerspective,
  open,
  onOpenChange,
  trigger,
  legalDocument,
  onCloseLegalDocument,
}: AccountChromeProps) {
  const strings = data.strings;
  const inIosApp = nativePlatform() === "ios";

  const goBack = () => {
    if (legalDocument) onCloseLegalDocument();
    else onOpenChange(false);
  };

  useEdgeSwipe(goBack, open && inIosApp);

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      direction="bottom"
      repositionInputs={false}
    >
      {trigger && <DrawerTrigger asChild>{trigger}</DrawerTrigger>}
      <DrawerContent
        onEscapeKeyDown={(event) => {
          if (!legalDocument) return;
          event.preventDefault();
          onCloseLegalDocument();
        }}
        className="bg-canvas-deep data-[vaul-drawer-direction=bottom]:max-h-[94svh] data-[vaul-drawer-direction=bottom]:rounded-t-(--r-tile)"
      >
        <DrawerHeader className="shrink-0 gap-1 border-b border-line px-4 py-4 text-left">
          <div className="flex items-center justify-between gap-3">
            <DrawerTitle className="font-display text-lg font-bold tracking-tight text-ink">
              {strings.title}
            </DrawerTitle>
            <SaveStatus
              labels={strings.status}
              words={data.language}
            />
          </div>
          <DrawerDescription className="sr-only">
            {strings.description}
          </DrawerDescription>
        </DrawerHeader>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            inert={legalDocument !== null}
            className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <ProfileHeader
              name={data.profile.name}
              email={data.profile.email}
              avatar={data.profile.avatarAnimated}
              photoUrl={data.profile.photoUrl}
              href={profileHref(data.profile.href, activePerspective)}
              linkLabel={data.profile.linkLabel}
              people={data.profile.people}
              onNavigate={() => onOpenChange(false)}
            />
            <PerspectiveRow
              data={data}
              activePerspective={activePerspective}
              onOpenChange={onOpenChange}
            />
            {accountSections(data).map((item) => (
              <AccountSectionBody
                key={item.key}
                section={item.key}
                label={sectionTitle(strings, item.key)}
                data={data}
              />
            ))}
          </div>
          {legalDocument ? (
            <div className="absolute inset-0 overflow-y-auto bg-canvas px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <LegalDocumentPane
                legalDocument={legalDocument}
                data={data}
                onBack={onCloseLegalDocument}
              />
            </div>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
