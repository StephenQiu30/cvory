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
