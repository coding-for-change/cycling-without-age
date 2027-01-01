"use client";

import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import type { NotifyLabels } from "@/components/action-feedback";
import { ConfirmButton } from "@/components/confirm-button";
import { cancelRideAction } from "../../actions";
import type { CancelSpotLabels } from "./cancel-spot-labels";

export function CancelRideButton({
  rideId,
  leaveTo,
  labels,
  errors,
}: {
  rideId: string;
  leaveTo: string;
  labels: CancelSpotLabels;
  errors: NotifyLabels["errors"];
}) {
  const router = useRouter();
  return (
    <ConfirmButton
      {...labels}
      icon={<X aria-hidden />}
      destructive
      size="default"
      className="min-h-12 flex-1 rounded-full border-line"
      errors={errors}
      action={() => cancelRideAction({ rideId })}
      onDone={() => router.replace(leaveTo)}
    />
  );
}
