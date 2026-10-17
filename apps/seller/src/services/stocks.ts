// data: stock screen over a fixed universe from historical daily closes. Deterministic given the data set.
// Live source: Yahoo chart endpoint (keyless). Fallback: bundled snapshot of the same data with its as_of date.
// No prices are ever made up: with neither source the service fails before payment (nothing charged).
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { ServiceError, type Service } from "../service.js";

const UNIVERSE = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AMD", "INTC", "CSCO", "T", "VZ", "PFE",
  "KO", "BAC", "WFC", "F", "GM", "XOM", "KMI", "CCL", "AAL", "SOFI", "PLTR", "CMCSA"];
const SOURCE_BASE = process.env.STOCK_HISTORY_BASE ?? "https://query1.finance.yahoo.com/v8/finance/chart/";
const CACHE = fileURLToPath(new URL("../../data/stocks-cache.json", import.meta.url));
const SNAPSHOT = fileURLToPath(new URL("../../data/stocks-snapshot.json", import.meta.url));
export const DISCLAIMER = "Screening output from historical prices. Not investment advice.";

type Series = { ticker: string; dates: string[]; closes: number[] };
type DataSet = { source: "live" | "snapshot"; as_of: string; fetched_at: string; origin: string; series: Series[] };

async function fetchSeries(ticker: string): Promise<Series> {
  const r = await fetch(`${SOURCE_BASE}${encodeURIComponent(ticker)}?range=1y&interval=1d`, {
    headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`${ticker}: HTTP ${r.status}`);
  const j = (await r.json()) as any;
  const res = j?.chart?.result?.[0];
  const ts: number[] = res?.timestamp ?? [];
  const cl: (number | null)[] = res?.indicators?.quote?.[0]?.close ?? [];
  const dates: string[] = [], closes: number[] = [];
  ts.forEach((t, i) => {
    const c = cl[i];
    if (typeof c === "number" && Number.isFinite(c) && c > 0) { dates.push(new Date(t * 1000).toISOString().slice(0, 10)); closes.push(c); }
  });
  if (closes.length < 200) throw new Error(`${ticker}: only ${closes.length} daily closes`);
  return { ticker, dates, closes };
}

let data: DataSet | null = null;
let loadError = "stock data not loaded yet";

/** Startup load: live first (cache it), else the bundled snapshot. Writes the snapshot too when asked to. */
export async function loadStockData(opts: { writeSnapshot?: boolean } = {}): Promise<DataSet | null> {
  try {
    const series: Series[] = [];
    for (const t of UNIVERSE) series.push(await fetchSeries(t));
    const as_of = series.map((s) => s.dates[s.dates.length - 1]).sort().at(-1)!;
    data = { source: "live", as_of, fetched_at: new Date().toISOString(), origin: SOURCE_BASE, series };
    await writeFile(CACHE, JSON.stringify(data));
    if (opts.writeSnapshot) await writeFile(SNAPSHOT, JSON.stringify({ ...data, source: "snapshot" }));
  } catch (e) {
    console.error(`stock-screen: live fetch failed (${(e as Error).message}); loading snapshot`);
    try {
      const snap = JSON.parse(await readFile(SNAPSHOT, "utf8")) as DataSet;
      data = { ...snap, source: "snapshot" };
    } catch {
      data = null;
      loadError = `live source failed (${(e as Error).message}) and no snapshot file exists`;
    }
  }
  if (data) console.log(`stock-screen: ${data.series.length} tickers, source ${data.source}, as_of ${data.as_of}`);
  return data;
}

const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

function metrics(s: Series) {
  const c = s.closes;
  const rets = c.slice(1).map((v, i) => v / c[i] - 1);
  const mean = rets.reduce((a, r) => a + r, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length - 1));
  let peak = c[0], dd = 0;
  for (const v of c) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
  return {
    last_close: round(c[c.length - 1]),
    return_1y_pct: round((c[c.length - 1] / c[0] - 1) * 100),
    volatility_pct: round(sd * Math.sqrt(252) * 100),
    max_drawdown_pct: round(dd * 100),
    from: s.dates[0], to: s.dates[s.dates.length - 1],
  };
}

export const stockScreen: Service = {
  id: "stock-screen",
  method: "POST",
  path: "/screen",
  priceUnits: "8000",
  description: "Affordable + steady growth screen over 25 liquid US tickers: 1y return, annualised volatility, max drawdown. " + DISCLAIMER,
  timeoutMs: 3000,
  inputSchema: {
    type: "object",
    required: ["max_price_usd", "limit"],
    properties: {
      max_price_usd: { type: "number", exclusiveMinimum: 0, maximum: 100000 },
      min_return_1y_pct: { type: "number", minimum: -100, maximum: 10000 },
      max_volatility_pct: { type: "number", exclusiveMinimum: 0, maximum: 1000 },
      limit: { type: "integer", minimum: 1, maximum: 10 },
    },
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    required: ["source", "as_of", "disclaimer", "universe_size", "matched", "stocks"],
    properties: {
      source: { enum: ["live", "snapshot"] }, as_of: { type: "string" }, disclaimer: { const: DISCLAIMER },
      universe_size: { type: "integer" }, matched: { type: "integer" }, ranking: { type: "string" },
      stocks: {
        type: "array",
        items: {
          type: "object",
          required: ["ticker", "last_close_usd", "return_1y_pct", "volatility_pct", "max_drawdown_pct", "fit"],
          properties: {
            ticker: { type: "string" }, last_close_usd: { type: "number" }, return_1y_pct: { type: "number" },
            volatility_pct: { type: "number" }, max_drawdown_pct: { type: "number" }, return_per_volatility: { type: "number" },
            fit: { type: "object" }, window: { type: "string" },
          },
        },
      },
    },
    additionalProperties: false,
  },
  handler: async (input: { max_price_usd: number; min_return_1y_pct?: number; max_volatility_pct?: number; limit: number }) => {
    if (!data) throw new ServiceError(503, "no_price_data", loadError); // 503: never settles, nothing charged
    const rows = data.series.map((s) => {
      const m = metrics(s);
      const fit = {
        price: m.last_close <= input.max_price_usd,
        return_1y: input.min_return_1y_pct === undefined || m.return_1y_pct >= input.min_return_1y_pct,
        volatility: input.max_volatility_pct === undefined || m.volatility_pct <= input.max_volatility_pct,
      };
      return { s, m, fit, score: m.return_1y_pct / m.volatility_pct };
    });
    const matched = rows.filter((r) => r.fit.price && r.fit.return_1y && r.fit.volatility)
      .sort((a, b) => b.score - a.score || a.m.last_close - b.m.last_close);
    return {
      source: data.source,
      as_of: data.as_of,
      disclaimer: DISCLAIMER,
      universe_size: data.series.length,
      matched: matched.length,
      ranking: "1y return / annualised volatility, ties by lower last close",
      stocks: matched.slice(0, input.limit).map((r) => ({
        ticker: r.s.ticker, last_close_usd: r.m.last_close, return_1y_pct: r.m.return_1y_pct, volatility_pct: r.m.volatility_pct,
        max_drawdown_pct: r.m.max_drawdown_pct, return_per_volatility: round(r.score, 3), fit: r.fit, window: `${r.m.from}..${r.m.to}`,
      })),
    };
  },
};
