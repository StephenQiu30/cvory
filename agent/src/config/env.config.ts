export function resolveDatabaseUrl(): string {
  const url = process.env.AGENT_DATABASE_URL;
  if (
    !url ||
    !/^postgres(ql)?:\/\//.test(url) ||
    new URL(url).pathname.length < 2
  ) {
    throw new Error('AGENT_DATABASE_URL must specify a PostgreSQL database');
  }
  return url;
}
export function resolvePort(): number {
  const port = Number(process.env.AGENT_PORT ?? 3002);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid AGENT_PORT');
  }
  return port;
}
