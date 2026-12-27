const DEFAULT_DATABASE_URL =
  'postgresql://cvory:cvory_dev_password@127.0.0.1:5432/cvory';

/**
 * Reads an optional non-empty environment variable, falling back when unset or empty.
 */
export function readEnv(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.length > 0 ? value : fallback;
}

/** Local browsers may open either hostname. Only mirror the configured scheme and port. */
export function frontendOrigins(configured: string): string[] {
  const local = /^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/.exec(
    configured
  );
  if (!local) return [configured];
  const alias = local[1] === 'localhost' ? '127.0.0.1' : 'localhost';
  return [configured, configured.replace(local[1], alias)];
}

/**
 * Resolves and validates the PostgreSQL connection string from environment variables.
 */
export function resolveDatabaseUrl(): string {
  const url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error('DATABASE_URL 必须使用 PostgreSQL 连接串');
  }
  return url;
}

/**
 * Parses a positive safe integer from an environment variable with upper-bound validation.
 */
export function parsePositiveIntEnv(
  name: string,
  fallback: number,
  max = Number.MAX_SAFE_INTEGER
): number {
  const rawValue = process.env[name];
  const parsed = rawValue === undefined ? fallback : Number(rawValue);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    throw new Error(`Invalid ${name}`);
  }
  return parsed;
}
