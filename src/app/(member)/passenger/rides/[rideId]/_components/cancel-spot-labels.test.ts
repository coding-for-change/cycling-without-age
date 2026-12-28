import en from "@/messages/app/en.json";
import { cancelSpotLabels } from "./cancel-spot-labels";

const copy = en.passenger.rides.detail.cancelRide;
const label = (seated: string[]) =>
  cancelSpotLabels(copy, seated, new Set(["me"]), "en").label;

it("speaks of my spot, this spot or these spots", () => {
  expect(label(["me"])).toBe("Cancel my spot");
  expect(label(["inge"])).toBe("Cancel this spot");
  expect(label(["me", "inge"])).toBe("Cancel these spots");
});

it("says the ride can still go ahead for others", () => {
  expect(cancelSpotLabels(copy, ["me"], new Set(["me"]), "en").body).toBe(
    "Only your spot is cancelled. The ride can still go ahead for others.",
  );
});
