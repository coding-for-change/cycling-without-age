import { clientIp } from "./client-ip";

const from = (value?: string) =>
  clientIp(new Headers(value ? { "x-forwarded-for": value } : {}));

describe("clientIp", () => {
  it("takes the address our own proxy appended, not one the client sent", () => {
    expect(from("1.1.1.1, 203.0.113.7")).toBe("203.0.113.7");
  });

  it("groups an IPv6 network, however it is written", () => {
    expect(from("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2");
    expect(from("2001:db8:1:2::9")).toBe("2001:db8:1:2");
    expect(from("2001:0db8::1")).toBe("2001:db8:0:0");
  });

  it("reads an IPv4 address mapped into IPv6", () => {
    expect(from("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("shares one bucket without a proxy", () => {
    expect(from()).toBe("unknown");
  });
});
