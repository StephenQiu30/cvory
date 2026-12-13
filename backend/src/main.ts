import "reflect-metadata";
import "dotenv/config";
import { FilesModule } from "./files/files";
import { Controller, Module, Get, Res, ServiceUnavailableException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { dirname } from "node:path";
import swagger from "swagger-ui-express";
import type { Response } from "express";
import { AuthModule } from "./auth/auth";
import { CoreModule, Cache, Database, integer } from "./core";
import { ResumesModule } from "./resumes/resumes";
import { specification } from "./contract";

@Controller()
class HealthController {
  constructor(
    private db: Database,
    private cache: Cache
  ) {}
  @Get("health") health() {
    return { status: "ok", contract_version: 1 };
  }
  @Get("health/ready") async ready() {
    const [db, cache] = await Promise.allSettled([
      this.db.user.findFirst({ select: { id: true } }),
      this.cache.ping(),
    ]);
    const postgres = db.status === "fulfilled" ? "up" : "down",
      redis = cache.status === "fulfilled" ? "up" : "down";
    if (postgres === "down" || redis === "down")
      throw new ServiceUnavailableException({ status: "degraded", postgres, redis });
    return { status: "ready", postgres, redis };
  }
  @Get("openapi.json") schema() {
    return specification;
  }
  @Get("redoc") redoc(@Res() res: Response) {
    res
      .type("html")
      .send(
        '<!doctype html><meta charset="utf-8"><redoc spec-url="/api/openapi.json"></redoc><script type="module" src="/api/redoc.js"></script>'
      );
  }
  @Get("redoc.js") script(@Res() res: Response) {
    res.sendFile("redoc.standalone.js", { root: dirname(require.resolve("redoc")) });
  }
}
@Module({
  imports: [CoreModule, AuthModule, ResumesModule, FilesModule],
  controllers: [HealthController],
})
class AppModule {}
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["error", "warn"],
    abortOnError: false,
  });
  app.setGlobalPrefix("api");
  app.useBodyParser("json", { limit: "5mb" });
  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN || "http://127.0.0.1:3000",
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  });
  app.use("/api/docs", swagger.serve, swagger.setup(specification));
  return app;
}
if (require.main === module)
  void createApp().then((app) => {
    app.enableShutdownHooks();
    return app.listen(integer("BACKEND_PORT", 3001, 65535), "0.0.0.0");
  });
