import { staticMapSize } from "./static-map-url";

describe("staticMapSize", () => {
  it("asks for a phone's cover at twice its width", () => {
    expect(staticMapSize(358, 179)).toEqual({ width: 640, height: 320 });
  });

  it("keeps the shape of a full-height desktop column", () => {
    expect(staticMapSize(435, 780)).toEqual({ width: 640, height: 1148 });
  });

  it("never asks for a side longer than Mapbox serves", () => {
    expect(staticMapSize(883, 1320)).toEqual({ width: 856, height: 1280 });
    expect(staticMapSize(266, 648)).toEqual({ width: 525, height: 1280 });
  });
});
