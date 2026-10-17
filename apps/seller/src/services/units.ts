// data: deterministic unit conversion (no upstream, no key). Two sellers compete on this capability:
// "basic" rounds to 4 decimals, "pro" returns 10 significant digits plus the conversion formula.
import { ServiceError, type Service } from "../service.js";

// Factor to the dimension's base unit (m, kg, L). Temperature is handled separately.
const FACTORS: Record<string, { dim: string; f: number }> = {
  mm: { dim: "length", f: 0.001 }, cm: { dim: "length", f: 0.01 }, m: { dim: "length", f: 1 }, km: { dim: "length", f: 1000 },
  in: { dim: "length", f: 0.0254 }, ft: { dim: "length", f: 0.3048 }, yd: { dim: "length", f: 0.9144 }, mi: { dim: "length", f: 1609.344 },
  mg: { dim: "mass", f: 1e-6 }, g: { dim: "mass", f: 0.001 }, kg: { dim: "mass", f: 1 }, oz: { dim: "mass", f: 0.028349523125 }, lb: { dim: "mass", f: 0.45359237 },
  ml: { dim: "volume", f: 0.001 }, l: { dim: "volume", f: 1 }, gal: { dim: "volume", f: 3.785411784 },
};
const TEMPS = ["C", "F", "K"];
const UNITS = [...Object.keys(FACTORS), ...TEMPS];

const toKelvin = (v: number, u: string) => (u === "C" ? v + 273.15 : u === "F" ? (v - 32) * 5 / 9 + 273.15 : v);
const fromKelvin = (k: number, u: string) => (u === "C" ? k - 273.15 : u === "F" ? (k - 273.15) * 9 / 5 + 32 : k);

function convert(value: number, from: string, to: string): { result: number; dimension: string; formula: string } {
  if (TEMPS.includes(from) || TEMPS.includes(to)) {
    if (!TEMPS.includes(from) || !TEMPS.includes(to)) throw new ServiceError(422, "incompatible_units", `${from} and ${to} measure different things`);
    return { result: fromKelvin(toKelvin(value, from), to), dimension: "temperature", formula: `${from} -> K -> ${to}` };
  }
  const a = FACTORS[from], b = FACTORS[to];
  if (a.dim !== b.dim) throw new ServiceError(422, "incompatible_units", `${from} (${a.dim}) and ${to} (${b.dim}) measure different things`);
  return { result: (value * a.f) / b.f, dimension: a.dim, formula: `x * ${a.f} / ${b.f}` };
}

export function units(tier: "basic" | "pro"): Service {
  const pro = tier === "pro";
  return {
    id: pro ? "unit-convert-pro" : "unit-convert-basic",
    method: "GET",
    path: "/convert",
    priceUnits: pro ? "2500" : "1000",
    description: pro
      ? "Unit conversion (length, mass, volume, temperature), 10 significant digits plus the formula used"
      : "Unit conversion (length, mass, volume, temperature), rounded to 4 decimals",
    timeoutMs: 3000,
    inputSchema: {
      type: "object",
      required: ["value", "from_unit", "to_unit"],
      properties: {
        value: { type: "string", pattern: "^-?\\d{1,12}(\\.\\d{1,8})?$" },
        from_unit: { enum: UNITS },
        to_unit: { enum: UNITS },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: "object",
      required: ["value", "from_unit", "to_unit", "result", "dimension", "precision"],
      properties: {
        value: { type: "number" }, from_unit: { type: "string" }, to_unit: { type: "string" },
        result: { type: "number" }, dimension: { type: "string" }, precision: { type: "string" },
        formula: { type: "string" },
      },
      additionalProperties: false,
    },
    handler: async ({ value, from_unit, to_unit }: { value: string; from_unit: string; to_unit: string }) => {
      const v = Number(value);
      const c = convert(v, from_unit, to_unit);
      const result = pro ? Number(c.result.toPrecision(10)) : Math.round(c.result * 1e4) / 1e4;
      return {
        value: v, from_unit, to_unit, result, dimension: c.dimension,
        precision: pro ? "10 significant digits" : "4 decimals",
        ...(pro ? { formula: c.formula } : {}),
      };
    },
  };
}
