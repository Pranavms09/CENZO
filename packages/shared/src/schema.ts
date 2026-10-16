// JSON Schema validation shared by sellers (self-check) and buyer (output check).
import { Ajv, type ValidateFunction } from "ajv";
import addFormats from "ajv-formats";

const ajv = new Ajv({ allErrors: true, strict: true });
(addFormats as unknown as (a: Ajv) => void)(ajv);

export type JsonSchema = Record<string, unknown>;

export function compile(schema: JsonSchema): ValidateFunction {
  return ajv.compile(schema);
}

// Buyer validates schemas published by third-party sellers: strict mode would reject unknown keywords.
const looseAjv = new Ajv({ allErrors: true, strict: false });
(addFormats as unknown as (a: Ajv) => void)(looseAjv);
const looseCache = new Map<string, ValidateFunction>();

/** Compile a third-party schema (strict off, formats on). Throws on an invalid schema. Cached by content. */
export function compileLoose(schema: JsonSchema): ValidateFunction {
  const key = JSON.stringify(schema);
  let v = looseCache.get(key);
  if (!v) looseCache.set(key, (v = looseAjv.compile(schema)));
  return v;
}

export function errorsText(v: ValidateFunction): string {
  return ajv.errorsText(v.errors, { separator: "; " });
}
