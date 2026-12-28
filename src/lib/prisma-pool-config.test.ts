import { poolConfigFromDatabaseUrl } from "./prisma-pool-config";

describe("poolConfigFromDatabaseUrl", () => {
  it("reads host, port, credentials and database", () => {
    expect(
      poolConfigFromDatabaseUrl(
        "mysql://app:p%40ss%2Fword@db.internal:3307/cwa",
      ),
    ).toMatchObject({
      host: "db.internal",
      port: 3307,
      user: "app",
      password: "p@ss/word",
      database: "cwa",
    });
  });

  it("falls back to the MySQL port and a five second connect timeout", () => {
    const config = poolConfigFromDatabaseUrl("mysql://app:secret@db/cwa");
    expect(config.port).toBe(3306);
    expect(config.connectTimeout).toBe(5000);
    expect(config.ssl).toBeUndefined();
    expect(config.connectionLimit).toBeUndefined();
    expect(config.acquireTimeout).toBeUndefined();
  });

  it("encrypts without verifying the certificate for accept_invalid_certs", () => {
    expect(
      poolConfigFromDatabaseUrl(
        "mysql://app:secret@db/cwa?sslaccept=accept_invalid_certs",
      ).ssl,
    ).toEqual({ rejectUnauthorized: false });
  });

  it("verifies the certificate for strict", () => {
    expect(
      poolConfigFromDatabaseUrl("mysql://app:secret@db/cwa?sslaccept=strict")
        .ssl,
    ).toBe(true);
  });

  it("maps the pool parameters Prisma used to read from the URL", () => {
    expect(
      poolConfigFromDatabaseUrl(
        "mysql://app:secret@db/cwa?connection_limit=7&connect_timeout=3&pool_timeout=20",
      ),
    ).toMatchObject({
      connectionLimit: 7,
      connectTimeout: 3000,
      acquireTimeout: 20000,
    });
  });

  it("ignores pool parameters that are not usable numbers", () => {
    const config = poolConfigFromDatabaseUrl(
      "mysql://app:secret@db/cwa?connection_limit=0&connect_timeout=soon",
    );
    expect(config.connectionLimit).toBeUndefined();
    expect(config.connectTimeout).toBe(5000);
  });

  it("refuses a TLS parameter it cannot honour instead of dropping it", () => {
    expect(() =>
      poolConfigFromDatabaseUrl("mysql://app:secret@db/cwa?sslcert=ca.pem"),
    ).toThrow("sslcert");
  });

  it("refuses an unknown sslaccept value without echoing the URL", () => {
    const connect = () =>
      poolConfigFromDatabaseUrl("mysql://app:secret@db/cwa?sslaccept=strikt");
    expect(connect).toThrow("sslaccept");
    expect(connect).not.toThrow("secret");
  });
});
