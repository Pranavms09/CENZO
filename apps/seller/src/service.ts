// Wraps a service handler so only a fully valid output gets a 2xx (and therefore settles).
// The x402 express middleware settles only when the final status is < 400.
import type { Request, RequestHandler } from "express";
import { compile, errorsText, type JsonSchema } from "@agent/shared/schema";

export class ServiceError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export type Service = {
  id: string;
  method: "GET" | "POST";
  path: string;
  priceUnits: string; // USDC base units, integer string
  description: string;
  inputSchema: JsonSchema;
  outputSchema: JsonSchema;
  timeoutMs: number;
  handler: (input: any, signal: AbortSignal) => Promise<unknown>;
  overridePriceUnits?: string;
  overridePayTo?: string;
  overrideAsset?: string;
  overrideNetwork?: string;
  skipOutputValidation?: boolean;
};

/** GET reads input from the query string, POST from the JSON body. */
const readInput = (s: Service, req: Request) => (s.method === "GET" ? { ...req.query } : req.body ?? {});

export function serve(s: Service): RequestHandler {
  const validIn = compile(s.inputSchema);
  const validOut = compile(s.outputSchema);
  return async (req, res) => {
    const fail = (status: number, code: string, detail: string) => {
      if (!res.headersSent) res.status(status).json({ error: code, detail, charged: false });
    };
    const input = readInput(s, req);
    if (!validIn(input)) return fail(400, "bad_input", errorsText(validIn));

    const ac = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ac.abort();
        reject(new ServiceError(504, "timeout", `handler exceeded ${s.timeoutMs}ms`));
      }, s.timeoutMs);
    });
    try {
      const out = await Promise.race([s.handler(input, ac.signal), timeout]);
      if (!s.skipOutputValidation && !validOut(out)) {
        console.error(`${s.id}: own output failed schema: ${errorsText(validOut)}`);
        return fail(500, "output_schema_violation", "seller produced invalid output; not charged");
      }
      res.status(200).json(out);
    } catch (e) {
      if (e instanceof ServiceError) return fail(e.status, e.code, e.message);
      console.error(`${s.id}: handler error: ${(e as Error).message}`);
      fail(502, "upstream_failed", "seller could not fulfil the request; not charged");
    } finally {
      clearTimeout(timer);
    }
  };
}
