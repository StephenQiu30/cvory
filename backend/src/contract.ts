import { Body } from "@nestjs/common";
import Ajv from "ajv/dist/2020";
import formats from "ajv-formats";
import type { components } from "./generated/api";
import { fail } from "./core";

export type Schema = components["schemas"];
export type Snapshot = Schema["ExportSnapshotRequest"];
export const specification = require("../openapi.json");
const schemas = structuredClone(specification.components.schemas);
// Only named properties cross the API boundary. Apply defaults on a private copy.
for (const schema of Object.values<any>(schemas)) {
  if (!schema.properties) continue;
  schema.additionalProperties = false;
  for (const [name, field] of Object.entries<any>(schema.properties)) {
    if (schema.required?.includes(name)) continue;
    if (field.type === "array") field.default = [];
    if (field.anyOf?.some((choice: { type: string }) => choice.type === "null"))
      field.default = null;
    if (field.$ref) field.default = {};
  }
}
const ajv = formats(
  new Ajv({ useDefaults: true, strict: false, removeAdditional: true, ownProperties: true })
);
ajv.addSchema({ components: { schemas } }, "api");
function parse<K extends keyof Schema>(key: K, value: unknown): Schema[K] {
  const check = ajv.getSchema("api#/components/schemas/" + key)!;
  if (!check(value)) {
    const e = check.errors![0];
    fail(422, [
      { loc: ["body", ...e.instancePath.split("/").slice(1)], msg: e.message, type: e.keyword },
    ]);
  }
  return value as Schema[K];
}
export function content(raw: unknown) {
  const result = parse("ResumeContent", structuredClone(raw));
  const avatar = result.basics!.avatar_url;
  if (avatar.startsWith("data:image/jpeg;base64,")) {
    const data = avatar.slice("data:image/jpeg;base64,".length),
      bytes = Buffer.from(data, "base64");
    if (
      bytes.toString("base64") !== data ||
      bytes.subarray(0, 3).toString("hex") !== "ffd8ff" ||
      bytes.subarray(-2).toString("hex") !== "ffd9"
    )
      fail(422, "无效的 JPEG 头像");
  } else if (avatar.length > 512) fail(422, "头像地址过长");
  return result;
}
export function input(key: keyof Schema) {
  return Body({
    transform(value: unknown) {
      const parsed = parse(key, value);
      if ("contract_version" in parsed && parsed.contract_version !== 1)
        fail(400, { code: "CONTRACT_UNSUPPORTED", message: "当前仅支持契约版本 1" });
      if ("content" in parsed) parsed.content = content(parsed.content);
      return parsed;
    },
  });
}
export function visible(snapshot: Snapshot) {
  const doc = content(snapshot.content),
    b = doc.basics!;
  const fields = schemas.BasicsSection.properties.visible_optional_fields.anyOf[0].items
    .enum as NonNullable<typeof b.visible_optional_fields>;
  for (const field of fields)
    if (b.visible_optional_fields && !b.visible_optional_fields.includes(field)) b[field] = "";
  if (b.avatar_alignment === "hidden") b.avatar_url = "";
  b.custom_fields = b.custom_fields!.filter((f) => f.visible);
  doc.sections = doc.sections!.filter((s) => s.visible);
  return { ...snapshot, content: doc };
}
