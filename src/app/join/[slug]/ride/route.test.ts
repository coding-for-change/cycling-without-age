import { GET } from "./route";

const call = (slug: string) =>
  GET(new Request(`https://0.0.0.0:3000/join/${slug}/ride`), {
    params: Promise.resolve({ slug }),
  });

describe("GET /join/[slug]/ride", () => {
  it("forwards an old poster link to the ride request form on the same host", async () => {
    const response = await call("teglporten");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "/passenger/rides/new?chapter=teglporten",
    );
  });

  it("escapes the slug", async () => {
    const response = await call("a&b=c");
    expect(response.headers.get("location")).toBe(
      "/passenger/rides/new?chapter=a%26b%3Dc",
    );
  });
});
