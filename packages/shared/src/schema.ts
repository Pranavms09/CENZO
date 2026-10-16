// JSON Schema validation shared by sellers (self-check) and buyer (output check).
import { Ajv, type ValidateFunction } from "ajv";
import addFormats from "ajv-formats";

const ajv = new Ajv({ allErrors: true, strict: true });
(addFormats as unknown as (a: Ajv) => void)(ajv);

export type JsonSchema = Record<string, unknown>;

export function compile(schema: JsonSchema): ValidateFunction {
  return ajv.compile(schema);
}

export function errorsText(v: ValidateFunction): string {
  return ajv.errorsText(v.errors, { separator: "; " });
}
