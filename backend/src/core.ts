import { Global, Module, Injectable, HttpException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { Redis } from "ioredis";
import { randomUUID } from "node:crypto";
import { databaseUrl } from "./database-url";

export const id = () => randomUUID().replaceAll("-", "");
export function fail(status: number, detail: string | Record<string, unknown> | unknown[]): never {
  throw new HttpException({ detail }, status);
}
export function integer(name: string, fallback: number, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) throw new Error("Invalid " + name);
  return n;
}
@Injectable()
export class Database extends PrismaClient {
  constructor() {
    super({
      adapter: new PrismaPg({ connectionString: databaseUrl(), connectionTimeoutMillis: 3000 }),
    });
  }
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
@Injectable()
export class Cache extends Redis {
  constructor() {
    super(process.env.REDIS_URL ?? "redis://127.0.0.1:6379/0", {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 3000,
    });
    this.on("error", () => console.warn("Redis unavailable"));
  }
  onModuleDestroy() {
    this.disconnect();
  }
}
@Global()
@Module({ providers: [Database, Cache], exports: [Database, Cache] })
export class CoreModule {}
