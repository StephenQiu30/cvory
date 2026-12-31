// Optional local desktop session. Chrome owns the user's login and every network request.
// No debugging port, exported session or changes to the user's normal Chrome profile.
import { spawn } from "node:child_process";
import { access, cp } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import "./build.mjs";

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const web = path("../frontend/.next/standalone/");
try {
  await access(join(web, "server.js"));
} catch {
  throw Error("请先在 frontend 执行 pnpm build。");
}
await cp(path("../frontend/public"), join(web, "public"), { recursive: true });
await cp(path("../frontend/.next/static"), join(web, ".next/static"), {
  recursive: true,
});
const host = "127.0.0.1";
const socket = createServer().listen(0, host);
await once(socket, "listening");
const { port } = socket.address();
await new Promise((resolve) => socket.close(resolve));
const origin = "http://" + host + ":" + port + "/career";
const server = spawn(process.execPath, ["server.js"], {
  cwd: web,
  env: { ...process.env, HOSTNAME: host, PORT: String(port) },
  stdio: "ignore",
});
function stop() {
  if (server.exitCode === null) server.kill();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null || i === 60)
      throw Error("简序本地页面未就绪。");
    const response = await fetch(origin, {
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    }).catch(() => null);
    await response?.body?.cancel();
    if (response?.ok) break;
    await delay(250);
  }
  console.log("本机简序", origin);
  console.log("请在日常 Chrome 中使用上方地址。按 Ctrl+C 停止本机前端。");
  const [code] = await once(server, "exit");
  if (code) process.exitCode = code;
} finally {
  stop();
}
