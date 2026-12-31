import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

const root = new URL("./", import.meta.url);
const rules = new URL("../backend/src/modules/career/boss/matching.ts", root);
// Ship exactly the same evaluator as the API and the job finder, with no remote code.
const matching = stripTypeScriptTypes(await readFile(rules, "utf8"));
const manifest = JSON.parse(
  await readFile(new URL("src/manifest.json", root), "utf8"),
);
for (const readOnly of [true, false]) {
  const output = new URL(readOnly ? "preview/dist/" : "dist/", root);
  await mkdir(output, { recursive: true });
  const spec = structuredClone(manifest);
  if (readOnly) {
    spec.name = "简序 · BOSS 只读核对";
    spec.action.default_title = spec.name;
    spec.description =
      "核对当前可见的职位列表、详情和附件，可将摘要带回本机简序。不能发起沟通、申请或发送简历。";
  }
  await writeFile(
    new URL("mode.js", output),
    `export const readOnly = ${readOnly};\n`,
  );
  await writeFile(new URL("matching.js", output), matching);
  for (const name of [
    "worker.js",
    "bridge.js",
    "page.js",
    "popup.html",
    "popup.js",
    "popup.css",
  ]) {
    await copyFile(new URL("src/" + name, root), new URL(name, output));
  }
  await writeFile(
    new URL("manifest.json", output),
    JSON.stringify(spec, null, 2),
  );
  console.log(spec.name, "→", output.pathname);
}
