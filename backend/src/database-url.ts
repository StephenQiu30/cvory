export function databaseUrl() {
  const url =
    process.env.DATABASE_URL ?? "postgresql://cvory:cvory_dev_password@127.0.0.1:5432/cvory";
  if (!/^postgres(ql)?:\/\//.test(url)) throw new Error("DATABASE_URL 必须使用 PostgreSQL 连接串");
  return url;
}
