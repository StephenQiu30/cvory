import {
  Controller,
  Post,
  Get,
  Injectable,
  ExecutionContext,
  UseGuards,
  Module,
  Ip,
  HttpCode,
  createParamDecorator,
} from "@nestjs/common";
import { randomInt, randomUUID, createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { Cache, Database, fail, id, integer } from "../core";
import { input, type Schema } from "../contract";

type Claims = { sub: string; email: string; jti: string; exp: number; type: "refresh" | "access" };
export const Current = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user
);
const revoked = (jti: string) => "cvory:jwt:blacklist:" + jti;
function secret(kind: string) {
  const value =
    process.env["JWT_" + kind.toUpperCase() + "_SECRET"] ??
    (process.env.APP_ENV === "production" ? "" : "dev-" + kind + "-secret-key-at-least-32-chars");
  if (value.length < 16 || (process.env.APP_ENV === "production" && value.startsWith("change-me")))
    throw new Error("Configure JWT " + kind + " secret");
  return value;
}
@Injectable()
export class Mail {
  async send(email: string, code: string) {
    const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
    if (!SMTP_USER || !SMTP_PASS) fail(503, "邮箱服务未配置");
    const client = nodemailer.createTransport({
      host: SMTP_HOST || "smtp.163.com",
      port: integer("SMTP_PORT", 465),
      secure: process.env.SMTP_SECURE !== "false",
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 8000,
      socketTimeout: 10000,
    });
    try {
      await client.sendMail({
        from: SMTP_FROM || SMTP_USER,
        to: email,
        subject: "简序登录验证码",
        text: "验证码为 " + code + "，10 分钟内有效。请勿转发。",
      });
    } catch {
      fail(503, "验证码发送失败，请稍后重试");
    }
  }
}
@Injectable()
export class AuthService {
  private readonly secrets = { access: secret("access"), refresh: secret("refresh") };
  private readonly ttl = {
    access: integer("JWT_ACCESS_EXPIRES_MINUTES", 15) * 60,
    refresh: integer("JWT_REFRESH_EXPIRES_DAYS", 14) * 86400,
  };
  constructor(
    private db: Database,
    private cache: Cache,
    private mail: Mail
  ) {}
  private digest(email: string, code: string) {
    return createHash("sha256").update([email, code, this.secrets.access].join(":")).digest("hex");
  }
  async send(email: string, ip: string) {
    email = email.trim().toLowerCase();
    const code = String(randomInt(100000, 1000000));
    // Reserve all three limits together. A failed send releases only its own code.
    const keys = ["cooldown", "hourly", "code", "attempts"].map(
      (k) => "cvory:otp:" + k + ":" + email
    );
    const hash = this.digest(email, code);
    const ok = await this.cache.eval(
      `
 if redis.call('exists', KEYS[1]) == 1 then return 0 end
 for _,i in ipairs({5,2}) do
 local n=redis.call('incr',KEYS[i])
 if n==1 then redis.call('expire',KEYS[i],3600) end
 if n>(i==5 and 20 or 10) then return 0 end
 end
 redis.call('set',KEYS[1],'1','EX',60)
 redis.call('set',KEYS[3],ARGV[1],'EX',600)
 redis.call('del',KEYS[4])
 return 1`,
      5,
      ...keys,
      "cvory:otp:ip:" + ip,
      hash
    );
    if (!ok) fail(429, "发送过于频繁，请稍后再试");
    try {
      await this.mail.send(email, code);
    } catch (e) {
      await this.cache.eval(
        "if redis.call('get',KEYS[1])==ARGV[1] then redis.call('del',KEYS[1],KEYS[2]) end",
        2,
        keys[2],
        keys[0],
        hash
      );
      throw e;
    }
    return { sent: true, expires_in_seconds: 600, retry_after_seconds: 60 };
  }
  async verify(email: string, code: string) {
    email = email.trim().toLowerCase();
    const ok = await this.cache.eval(
      `
 local hash=redis.call('get',KEYS[1])
 if not hash then return 0 end
 if hash==ARGV[1] then redis.call('del',KEYS[1],KEYS[2]);return 1 end
 local n=redis.call('incr',KEYS[2])
 if n==1 then redis.call('expire',KEYS[2],600) end
 if n>=5 then redis.call('del',KEYS[1],KEYS[2]);return -2 end
 return -1`,
      2,
      "cvory:otp:code:" + email,
      "cvory:otp:attempts:" + email,
      this.digest(email, code)
    );
    if (ok !== 1)
      fail(
        400,
        ok === -1
          ? "验证码不正确，请重新输入"
          : ok === -2
            ? "验证码错误次数过多，请重新获取"
            : "验证码已过期或不存在，请重新获取"
      );
    const now = new Date();
    return this.issue(
      await this.db.user.upsert({
        where: { email },
        create: { email, id: id(), created_at: now, last_login_at: now },
        update: { last_login_at: now },
      })
    );
  }
  private issue({ id, email }: Schema["AuthUserResponse"]) {
    const sign = (type: Claims["type"]) =>
      jwt.sign({ sub: id, email, type, jti: randomUUID() }, this.secrets[type], {
        algorithm: "HS256",
        expiresIn: this.ttl[type],
      });
    return {
      access_token: sign("access"),
      refresh_token: sign("refresh"),
      expires_in_seconds: this.ttl.access,
      user: { id, email },
    };
  }
  decode(token: string, type: Claims["type"]) {
    try {
      const p = jwt.verify(token, this.secrets[type], { algorithms: ["HS256"] });
      if (
        typeof p !== "string" &&
        p.type === type &&
        typeof p.sub === "string" &&
        typeof p.email === "string" &&
        typeof p.jti === "string" &&
        typeof p.exp === "number"
      )
        return p as Claims;
    } catch {}
    fail(401, "令牌无效或已过期");
  }
  async access(token: string) {
    const p = this.decode(token, "access");
    if (await this.cache.exists(revoked(p.jti))) fail(401, "访问令牌已失效，请重新登录");
    return p;
  }
  private revoke(p: Claims) {
    return this.cache.set(
      revoked(p.jti),
      "1",
      "EX",
      Math.max(1, p.exp - Math.floor(Date.now() / 1000)),
      "NX"
    );
  }
  async refresh(token: string) {
    const p = this.decode(token, "refresh");
    const user = await this.db.user.findUnique({ where: { id: p.sub } });
    if (!user || !(await this.revoke(p))) fail(401, "刷新令牌已失效，请重新验证邮箱");
    return this.issue(user);
  }
  async logout(p: Claims, refresh?: string | null) {
    await this.revoke(p);
    if (refresh) {
      let other: Claims;
      try {
        other = this.decode(refresh, "refresh");
      } catch {
        return { logged_out: true };
      }
      if (other.sub === p.sub) await this.revoke(other);
    }
    return { logged_out: true };
  }
}
@Injectable()
export class AuthGuard {
  constructor(private service: AuthService) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? "")?.[1];
    if (!token) fail(401, "缺少访问令牌");
    req.user = await this.service.access(token);
    return true;
  }
}
@Controller("auth")
class AuthController {
  constructor(private service: AuthService) {}
  @Post("otp/send")
  @HttpCode(200)
  send(@Ip() ip: string, @input("SendOtpRequest") b: Schema["SendOtpRequest"]) {
    return this.service.send(b.email, ip);
  }
  @Post("otp/verify")
  @HttpCode(200)
  verify(@input("VerifyOtpRequest") b: Schema["VerifyOtpRequest"]) {
    return this.service.verify(b.email, b.code);
  }
  @Post("refresh")
  @HttpCode(200)
  refresh(@input("RefreshTokenRequest") b: Schema["RefreshTokenRequest"]) {
    return this.service.refresh(b.refresh_token);
  }
  @UseGuards(AuthGuard)
  @Post("logout")
  @HttpCode(200)
  logout(@Current() p: Claims, @input("LogoutRequest") b: Schema["LogoutRequest"]) {
    return this.service.logout(p, b.refresh_token);
  }
  @UseGuards(AuthGuard)
  @Get("me")
  me(@Current() p: Claims) {
    return { id: p.sub, email: p.email };
  }
}
@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, Mail],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
