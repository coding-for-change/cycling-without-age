import {
  rideCardPlace,
  rideHeadline,
  riderContact,
  riderPickup,
} from "./ride-presentation";

const strings = {
  via: "to",
  models: {
    event: "Event ride",
    functional: "Functional ride",
    pleasure: "Pleasure ride",
  },
};

const phrases = {
  rideTo: "Ride to {destination}",
  rideFrom: "Ride from {place}",
  words: "en-GB" as const,
};

const ride = (
  overrides: Partial<{
    model: "event" | "functional" | "pleasure";
    title: string | null;
    locationName: string | null;
    destinationName: string | null;
  }>,
) => ({
  model: "pleasure" as const,
  title: null,
  locationName: null,
  destinationName: null,
  ...overrides,
});

describe("rideHeadline", () => {
  it("uses the event's own title", () => {
    expect(
      rideHeadline(
        ride({
          model: "event",
          title: " Summer picnic ",
          locationName: "Park",
        }),
        strings,
        phrases,
      ),
    ).toBe("Summer picnic");
  });

  it("names the destination of a functional ride", () => {
    expect(
      rideHeadline(
        ride({
          model: "functional",
          locationName: "Sonnenhof",
          destinationName: "Dr. Weber",
        }),
        strings,
        phrases,
      ),
    ).toBe("Ride to Dr. Weber");
  });

  it("names the starting place of a pleasure ride", () => {
    expect(
      rideHeadline(
        ride({ model: "pleasure", locationName: "Sonnenhof" }),
        strings,
        phrases,
      ),
    ).toBe("Ride from Sonnenhof");
  });

  it("ignores a title on a ride that is not an event", () => {
    expect(
      rideHeadline(
        ride({
          model: "pleasure",
          title: "Ignored",
          locationName: "Sonnenhof",
        }),
        strings,
        phrases,
      ),
    ).toBe("Ride from Sonnenhof");
  });

  it("falls back to the route without phrases", () => {
    expect(
      rideHeadline(
        ride({
          model: "functional",
          locationName: "Sonnenhof",
          destinationName: "Dr. Weber",
        }),
        strings,
      ),
    ).toBe("Sonnenhof to Dr. Weber");
  });

  it("falls back to the place, then the model name", () => {
    expect(
      rideHeadline(
        ride({ model: "functional", locationName: "Sonnenhof" }),
        strings,
        phrases,
      ),
    ).toBe("Sonnenhof");
    expect(rideHeadline(ride({ model: "event" }), strings, phrases)).toBe(
      "Event ride",
    );
  });
});

describe("rideCardPlace", () => {
  it("shows the pickup under a functional ride's destination", () => {
    expect(
      rideCardPlace(
        ride({
          model: "functional",
          locationName: "Sonnenhof",
          destinationName: "Dr. Weber",
        }),
      ),
    ).toBe("Sonnenhof");
  });

  it("does not repeat a place the headline already names", () => {
    expect(
      rideCardPlace(ride({ model: "pleasure", locationName: "Sonnenhof" })),
    ).toBeNull();
    expect(
      rideCardPlace(ride({ model: "event", locationName: "Park" })),
    ).toBeNull();
  });

  it("shows where an event happens", () => {
    expect(
      rideCardPlace(
        ride({ model: "event", title: "Picnic", locationName: "Park" }),
      ),
    ).toBe("Park");
  });
});

describe("riderContact", () => {
  const relative = { name: "Rita Relative", phoneNumber: null };

  it("names the booker even when nobody has a phone number", () => {
    expect(
      riderContact({
        userId: null,
        managedByUserId: "relative",
        user: null,
        managedBy: relative,
      }),
    ).toEqual({
      bookedBy: "Rita Relative",
      phone: null,
      chatUserId: "relative",
    });
  });

  it("rings the booker when the rider has no number of their own", () => {
    expect(
      riderContact({
        userId: null,
        managedByUserId: "relative",
        user: null,
        managedBy: { ...relative, phoneNumber: "+45 12 34 56 78" },
      }),
    ).toEqual({
      bookedBy: "Rita Relative",
      phone: "+45 12 34 56 78",
      chatUserId: "relative",
    });
  });

  it("reaches a rider with their own account directly", () => {
    expect(
      riderContact({
        userId: "rider",
        managedByUserId: "rider",
        user: { phoneNumber: null },
        managedBy: { name: "Rhea Rider", phoneNumber: null },
      }),
    ).toEqual({ bookedBy: null, phone: null, chatUserId: "rider" });
  });

  it("writes to the booker of a rider whose own account has no number", () => {
    expect(
      riderContact({
        userId: "rider",
        managedByUserId: "relative",
        user: { phoneNumber: null },
        managedBy: relative,
      }).chatUserId,
    ).toBe("relative");
  });
});

describe("riderPickup", () => {
  const home = {
    residence: "home" as const,
    address: "Kongevejen 100, Kongens Lyngby",
    latitude: null,
    longitude: null,
  };

  it("leaves the home address off an event, where riders come to the start", () => {
    expect(riderPickup("event", home, "Care home")).toBeNull();
  });

  it("keeps the pickup on a personal ride", () => {
    expect(riderPickup("pleasure", home, "Care home")).toBe("Kongevejen 100");
  });
});
