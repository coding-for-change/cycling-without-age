export type PoolConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl: boolean | { rejectUnauthorized: boolean } | undefined;
  connectionLimit: number | undefined;
  connectTimeout: number;
  acquireTimeout: number | undefined;
};

const DEFAULT_CONNECT_TIMEOUT_SECONDS = 5;
const DEFAULT_MYSQL_PORT = 3306;

const seconds = (value: string | null) => {
  const parsed = Number(value);
  return value !== null && Number.isFinite(parsed) && parsed >= 0
    ? parsed * 1000
    : undefined;
};

const positiveInteger = (value: string | null) => {
  const parsed = Number(value);
  return value !== null && Number.isInteger(parsed) && parsed > 0
    ? parsed
    : undefined;
};

const UNSUPPORTED_TLS_PARAMETERS = ["sslcert", "sslidentity", "sslpassword"];

const tls = (params: URLSearchParams): PoolConfig["ssl"] => {
  const unsupported = UNSUPPORTED_TLS_PARAMETERS.filter((name) =>
    params.has(name),
  );
  if (unsupported.length > 0) {
    throw new Error(
      `DATABASE_URL sets ${unsupported.join(", ")}, which the database driver does not read`,
    );
  }
  const sslaccept = params.get("sslaccept");
  if (sslaccept === null) return undefined;
  if (sslaccept === "strict") return true;
  if (sslaccept === "accept_invalid_certs") {
    return { rejectUnauthorized: false };
  }
  throw new Error("DATABASE_URL sets sslaccept to a value that is not known");
};

export function poolConfigFromDatabaseUrl(databaseUrl: string): PoolConfig {
  const url = new URL(databaseUrl);
  const params = url.searchParams;
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : DEFAULT_MYSQL_PORT,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    ssl: tls(params),
    connectionLimit: positiveInteger(params.get("connection_limit")),
    connectTimeout:
      seconds(params.get("connect_timeout")) ??
      DEFAULT_CONNECT_TIMEOUT_SECONDS * 1000,
    acquireTimeout: seconds(params.get("pool_timeout")),
  };
}
