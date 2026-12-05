#!/usr/bin/env node
// Menghasilkan tipe TypeScript untuk frontend dari kontrak OpenAPI.
//
// Sumber tunggal: openapi/openapi.yaml. Jalankan: npm run api:types
// Mode --check memastikan file hasil generate tidak basi (dipakai di CI).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import prettier from "prettier";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const specPath = resolve(root, "openapi/openapi.yaml");
const outPath = resolve(root, "src/lib/api-types.ts");
const checkMode = process.argv.includes("--check");

const spec = parse(readFileSync(specPath, "utf8"));
const schemas = spec.components?.schemas ?? {};

const METHODS = new Set(["get", "post", "put", "patch", "delete"]);
const refName = (ref) => ref.split("/").pop();

function render(schema, depth = 0) {
  if (!schema) return "unknown";
  if (schema.$ref) return refName(schema.$ref);
  if (schema.allOf) return schema.allOf.map((s) => render(s, depth)).join(" & ");
  if (schema.oneOf) return schema.oneOf.map((s) => render(s, depth)).join(" | ");
  if (schema.anyOf) return schema.anyOf.map((s) => render(s, depth)).join(" | ");
  if (schema.enum) return schema.enum.map((v) => JSON.stringify(v)).join(" | ");

  const types = Array.isArray(schema.type)
    ? schema.type
    : schema.type
      ? [schema.type]
      : ["unknown"];
  if (types.length > 1) {
    return types.map((t) => renderType(t, schema, depth)).join(" | ");
  }
  return renderType(types[0], schema, depth);
}

function renderType(type, schema, depth) {
  switch (type) {
    case "string":
      return "string";
    case "integer":
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array": {
      const inner = render(schema.items, depth);
      return inner.includes(" | ") ? `(${inner})[]` : `${inner}[]`;
    }
    case "object":
      return renderObject(schema, depth);
    default:
      return "unknown";
  }
}

function renderObject(schema, depth) {
  const entries = Object.entries(schema.properties ?? {});
  const required = new Set(schema.required ?? []);
  const pad = "  ".repeat(depth + 1);
  const close = "  ".repeat(depth);

  if (entries.length === 0) {
    // Peta dengan nilai bertipe, mis. { [itemId]: string[] }.
    if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
      return `Record<string, ${render(schema.additionalProperties, depth)}>`;
    }
    return schema.additionalProperties === true
      ? "Record<string, unknown>"
      : "Record<string, never>";
  }

  const body = entries
    .map(([name, propSchema]) => {
      const safe = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)
        ? name
        : JSON.stringify(name);
      const optional = required.has(name) ? "" : "?";
      return `${pad}${safe}${optional}: ${render(propSchema, depth + 1)};`;
    })
    .join("\n");
  const extra =
    schema.additionalProperties === true
      ? `\n${pad}[key: string]: unknown;`
      : "";
  return `{\n${body}${extra}\n${close}}`;
}

const schemaBlocks = Object.keys(schemas)
  .sort()
  .map((name) => `export type ${name} = ${render(schemas[name], 0)};`);

const operationBlocks = [];
for (const [route, item] of Object.entries(spec.paths ?? {})) {
  for (const [method, op] of Object.entries(item)) {
    if (!METHODS.has(method)) continue;
    const lines = [];
    lines.push(
      `  ${JSON.stringify(`${method} ${route}`)}: {`,
    );
    const bodySchema = op.requestBody?.content?.["application/json"]?.schema;
    if (bodySchema) {
      lines.push(`    body: ${render(bodySchema, 2)};`);
    }
    lines.push("    responses: {");
    for (const [status, response] of Object.entries(op.responses ?? {})) {
      const schema = response?.content?.["application/json"]?.schema;
      if (schema) {
        lines.push(`      ${status}: ${render(schema, 3)};`);
      }
    }
    lines.push("    };");
    lines.push("  };");
    operationBlocks.push(lines.join("\n"));
  }
}

const header = [
  "// AUTO-GENERATED oleh scripts/gen-api-types.mjs. Jangan diedit manual.",
  "// Sumber: openapi/openapi.yaml. Regenerate dengan: npm run api:types",
  "",
].join("\n");

const code = [
  header,
  schemaBlocks.join("\n\n"),
  "",
  "export interface ApiOperations {",
  operationBlocks.join("\n"),
  "}",
  "",
  "export type ApiOperation = keyof ApiOperations;",
  "",
].join("\n");

const formatted = await prettier.format(code, { filepath: outPath });

if (checkMode) {
  const current = (() => {
    try {
      return readFileSync(outPath, "utf8");
    } catch {
      return "";
    }
  })();
  if (current !== formatted) {
    console.error(
      "src/lib/api-types.ts basi. Jalankan: npm run api:types",
    );
    process.exit(1);
  }
  console.log("api-types.ts sesuai dengan openapi/openapi.yaml");
} else {
  writeFileSync(outPath, formatted);
  console.log(
    `api-types.ts ditulis: ${schemaBlocks.length} schema, ${operationBlocks.length} operasi`,
  );
}
