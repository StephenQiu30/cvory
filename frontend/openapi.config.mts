import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { generateService } from "@umijs/openapi";

const source = process.env.OPENAPI_SCHEMA_URL || "../backend/openapi.json";
const schemaPath = /^https?:\/\//.test(source) ? source : resolve(source);

// Umi bundles Prettier 2. Keep it isolated from the app's Prettier 3 Tailwind plugin.
process.chdir(resolve(import.meta.dirname, ".."));
await generateService({
  schemaPath,
  serversPath: resolve(import.meta.dirname, "src"),
  requestLibPath: 'import { request } from "@/lib/request"',
  hook: {
    customType(schema, namespace, getType) {
      if (schema?.format === "binary") return "Blob";
      if (
        schema &&
        "contentMediaType" in schema &&
        schema.contentMediaType === "application/octet-stream"
      )
        return "File";
      return getType(schema, namespace);
    },
  },
});

// Derive validation limits from the same document as the HTTP client.
const spec = /^https?:/.test(schemaPath)
  ? await (await fetch(schemaPath)).json()
  : JSON.parse(await readFile(schemaPath, "utf8"));
const limits = Object.fromEntries(
  ["BasicsSection", "CustomFieldItem", "ResumeSection", "ResumeSectionItem"].map((name) => {
    const fields = spec.components.schemas[name].properties;
    return [
      name,
      Object.fromEntries(
        Object.keys(fields)
          .filter((key) => Number.isInteger(fields[key].maxLength))
          .map((key) => [key, fields[key].maxLength])
      ),
    ];
  })
);
await writeFile(
  resolve(import.meta.dirname, "src/api/field-limits.mjs"),
  "// Generated from OpenAPI.\nexport const limits = " + JSON.stringify(limits) + ";\n"
);
