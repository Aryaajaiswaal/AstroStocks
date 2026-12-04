import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { MARKET_SYMBOLS } from "../../shared/market";
import { getLLMConfigurationErrors, invokeLLM } from "./llm";
import { providerFailureStatus, runAstroStocksAgent } from "./researchAgent";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { rateLimit, requestLogger, securityMiddleware } from "./security";

const quoteCache = new Map<string, { expiresAt: number; value: Awaited<ReturnType<typeof fetchYahooQuote>> }>();
const CACHE_TTL_MS = 45_000;
const UPSTREAM_TIMEOUT_MS = 12_000;
const RESEARCH_ENGINE_TIMEOUT_MS = 30_000;
const ASTRO_ENGINE_URL = (process.env.ASTRO_ENGINE_URL || "http://127.0.0.1:8001").replace(/\/$/, "");

function fetchUpstream(url: string | URL, init: RequestInit = {}, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  return fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });
}

function upstreamFailureStatus(error: unknown) {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? 504 : 502;
}

async function fetchYahooQuote(symbol: typeof MARKET_SYMBOLS[number]) {
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol.yahooSymbol}`);
  url.searchParams.set("range", "6mo");
  url.searchParams.set("interval", "1d");
  url.searchParams.set("events", "history");
  const response = await fetchUpstream(url, { headers: { "User-Agent": "AstroStocks/1.0" } });
  if (!response.ok) throw new Error(`Market provider returned ${response.status}`);
  const payload = await response.json() as { chart?: { result?: Array<{ meta: Record<string, unknown>; timestamp?: number[]; indicators?: { quote?: Array<{ open?: Array<number | null>; high?: Array<number | null>; low?: Array<number | null>; close?: Array<number | null>; volume?: Array<number | null> }> } }> } };
  const result = payload.chart?.result?.[0];
  if (!result) throw new Error("Market provider returned no quote");
  const meta = result.meta;
  const price = Number(meta.regularMarketPrice ?? meta.chartPreviousClose);
  const previousClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);
  if (!Number.isFinite(price) || !Number.isFinite(previousClose)) throw new Error("Market provider returned an invalid price");
  const quote = result.indicators?.quote?.[0] ?? {};
  const opens = quote.open ?? [];
  const highs = quote.high ?? [];
  const lows = quote.low ?? [];
  const closes = quote.close ?? [];
  const volumes = quote.volume ?? [];
  const timestamps = result.timestamp ?? [];
  const candles = timestamps.flatMap((time, index) => {
    const open = opens[index];
    const high = highs[index];
    const low = lows[index];
    const close = closes[index];
    const volume = volumes[index];
    if (
      !Number.isFinite(time)
      || typeof open !== "number" || !Number.isFinite(open)
      || typeof high !== "number" || !Number.isFinite(high)
      || typeof low !== "number" || !Number.isFinite(low)
      || typeof close !== "number" || !Number.isFinite(close)
      || (volume != null && (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0))
      || Math.min(open, high, low, close) <= 0
      || high < Math.max(open, close, low)
      || low > Math.min(open, close, high)
    ) return [];
    return [{ time, open, high, low, close, volume: volume ?? 0 }];
  })
    .sort((left, right) => left.time - right.time)
    .filter((item, index, values) => index === 0 || item.time !== values[index - 1].time)
    .slice(-130);
  return {
    symbol: symbol.symbol,
    yahooSymbol: symbol.yahooSymbol,
    company: symbol.company,
    sector: symbol.sector,
    currency: String(meta.currency ?? "INR"),
    exchange: String(meta.exchangeName ?? "NSE"),
    price,
    change: price - previousClose,
    changePercent: previousClose ? ((price - previousClose) / previousClose) * 100 : 0,
    previousClose,
    dayHigh: typeof meta.regularMarketDayHigh === "number" ? meta.regularMarketDayHigh : null,
    dayLow: typeof meta.regularMarketDayLow === "number" ? meta.regularMarketDayLow : null,
    volume: typeof meta.regularMarketVolume === "number" ? meta.regularMarketVolume : null,
    fiftyTwoWeekHigh: typeof meta.fiftyTwoWeekHigh === "number" ? meta.fiftyTwoWeekHigh : null,
    fiftyTwoWeekLow: typeof meta.fiftyTwoWeekLow === "number" ? meta.fiftyTwoWeekLow : null,
    marketState: String(meta.marketState ?? "REGULAR"),
    asOf: typeof meta.regularMarketTime === "number"
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : timestamps.length ? new Date(timestamps[timestamps.length - 1] * 1000).toISOString() : new Date().toISOString(),
    candles,
  };
}

async function getQuote(symbol: typeof MARKET_SYMBOLS[number]) {
  const cached = quoteCache.get(symbol.symbol);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = await fetchYahooQuote(symbol);
  quoteCache.set(symbol.symbol, { expiresAt: Date.now() + CACHE_TTL_MS, value });
  return value;
}

function birthPayload(profile: Record<string, string>) {
  return {
    birth_date: profile.birthDate || profile.birth_date,
    birth_time: profile.birthTime || profile.birth_time,
    place: profile.place,
    latitude: profile.latitude !== undefined && profile.latitude !== "" ? Number(profile.latitude) : undefined,
    longitude: profile.longitude !== undefined && profile.longitude !== "" ? Number(profile.longitude) : undefined,
    timezone: profile.timezone,
    name: profile.name,
  };
}

async function requestDeterministicAlignment(symbol: string, profile: Record<string, string>) {
  const birth = birthPayload(profile);
  if (!birth.birth_date || !birth.birth_time || !birth.place) return null;
  const response = await fetchUpstream(`${ASTRO_ENGINE_URL}/v1/alignment`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol, birth, numerology_system: profile.numerologySystem || "Pythagorean" }) }, RESEARCH_ENGINE_TIMEOUT_MS);
  if (!response.ok) throw new Error(`Astro engine returned ${response.status}`);
  return await response.json() as Record<string, unknown>;
}

async function requestKundli(profile: Record<string, string>) {
  const birth = birthPayload(profile);
  if (!birth.birth_date || !birth.birth_time || !birth.place) return null;
  const response = await fetchUpstream(`${ASTRO_ENGINE_URL}/v1/kundli`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...birth, numerology_system: profile.numerologySystem || "Pythagorean" }),
  }, RESEARCH_ENGINE_TIMEOUT_MS);
  if (!response.ok) {
    let message = `Kundli engine returned ${response.status}`;
    try {
      const body = await response.json() as { detail?: string | Array<{ msg?: string }> };
      if (typeof body.detail === "string") message = body.detail;
      else if (Array.isArray(body.detail) && body.detail[0]?.msg) message = body.detail.map(d => d.msg).join("; ");
    } catch {
      const text = await response.text().catch(() => "");
      if (text) message = text;
    }
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return await response.json() as Record<string, unknown>;
}

/** Derived Kundli facts only — never send raw DOB / exact birth time / exact place to the LLM. */
function derivedKundliFacts(profile: Record<string, string>, alignment?: Record<string, unknown> | null) {
  const userProfile = (alignment?.user_profile as Record<string, unknown> | undefined) ?? {};
  return {
    rashi: String(userProfile.rashi ?? profile.rashi ?? ""),
    nakshatra: String(userProfile.nakshatra ?? profile.nakshatra ?? ""),
    nakshatra_pada: userProfile.nakshatra_pada ?? profile.nakshatra_pada,
    lagna: userProfile.lagna ?? null,
    dasha: userProfile.dasha ?? profile.dasha ?? null,
    life_path: (userProfile.numerology as Record<string, unknown> | undefined)?.life_path ?? profile.lifePath ?? null,
    numerology_system: profile.numerologySystem || "Pythagorean",
    calculated_by_engine: Boolean(profile.calculatedByEngine || userProfile.rashi),
  };
}

async function requestTechnicalAnalysis(symbol: typeof MARKET_SYMBOLS[number]) {
  const quote = await getQuote(symbol);
  const response = await fetchUpstream(`${ASTRO_ENGINE_URL}/v1/technical`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol: symbol.symbol, candles: quote.candles }) }, RESEARCH_ENGINE_TIMEOUT_MS);
  if (!response.ok) throw new Error(`Technical engine returned ${response.status}`);
  return await response.json() as Record<string, unknown>;
}

async function requestMLAnalysis(symbol: typeof MARKET_SYMBOLS[number]) {
  const quote = await getQuote(symbol);
  const response = await fetchUpstream(`${ASTRO_ENGINE_URL}/v1/ml`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol: symbol.symbol, candles: quote.candles }) }, RESEARCH_ENGINE_TIMEOUT_MS);
  if (!response.ok) throw new Error(`ML engine returned ${response.status}`);
  return await response.json() as Record<string, unknown>;
}

function decodeXml(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}

function rssTag(item: string, tag: string) {
  const match = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, "")) : "";
}

async function fetchNewsItems(symbol: typeof MARKET_SYMBOLS[number]) {
  const query = `${symbol.symbol} ${symbol.company} stock`;
  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", query);
  url.searchParams.set("hl", "en-IN");
  url.searchParams.set("gl", "IN");
  url.searchParams.set("ceid", "IN:en");
  const response = await fetchUpstream(url, { headers: { "User-Agent": "AstroStocks/1.0" } });
  if (!response.ok) throw new Error(`News provider returned ${response.status}`);
  const xml = await response.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 8).map(match => {
    const raw = match[1];
    const source = raw.match(/<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/i);
    return { title: rssTag(raw, "title"), publisher: source ? decodeXml(source[2]) : "Google News", url: rssTag(raw, "link"), published_at: rssTag(raw, "pubDate"), source_url: source ? decodeXml(source[1]) : null };
  }).filter(item => item.title && item.url && item.published_at);
  return { query, items };
}

async function requestNewsAnalysis(symbol: typeof MARKET_SYMBOLS[number]) {
  const news = await fetchNewsItems(symbol);
  const response = await fetchUpstream(`${ASTRO_ENGINE_URL}/v1/news-sentiment`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol: symbol.symbol, query: news.query, items: news.items }) }, RESEARCH_ENGINE_TIMEOUT_MS);
  if (!response.ok) throw new Error(`News sentiment engine returned ${response.status}`);
  return await response.json() as Record<string, unknown>;
}

async function requestFusionAnalysis(symbol: typeof MARKET_SYMBOLS[number], profile: Record<string, string>) {
  const quote = await getQuote(symbol);
  const [technicalResult, mlResult, newsResult, astroResult] = await Promise.allSettled([
    requestTechnicalAnalysis(symbol),
    requestMLAnalysis(symbol),
    requestNewsAnalysis(symbol),
    requestDeterministicAlignment(symbol.symbol, profile),
  ]);
  const technical = technicalResult.status === "fulfilled" ? technicalResult.value : null;
  const ml = mlResult.status === "fulfilled" ? mlResult.value : null;
  const news = newsResult.status === "fulfilled" ? newsResult.value : null;
  const astro = astroResult.status === "fulfilled" ? astroResult.value : null;
  const technicalSignal = technical?.signal as Record<string, unknown> | undefined;
  const mlSignal = ml?.signal as Record<string, unknown> | undefined;
  const newsSignal = news?.signal as Record<string, unknown> | undefined;
  const astroSignal = astro?.personal_alignment as Record<string, unknown> | undefined;
  const response = await fetchUpstream(`${ASTRO_ENGINE_URL}/v1/fusion`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol: symbol.symbol, market_change_percent: quote.changePercent, technical_score: typeof technicalSignal?.score === "number" ? technicalSignal.score : null, technical_confidence: typeof technicalSignal?.confidence === "number" ? technicalSignal.confidence : 0, ml_probability_up: typeof mlSignal?.probability_up === "number" ? mlSignal.probability_up : null, ml_confidence: typeof mlSignal?.confidence === "number" ? mlSignal.confidence : 0, news_score: typeof newsSignal?.score === "number" ? newsSignal.score : null, news_confidence: typeof newsSignal?.confidence === "number" ? newsSignal.confidence : 0, astro_score: typeof astroSignal?.score === "number" ? astroSignal.score : null, astro_direction: typeof astroSignal?.direction === "string" ? astroSignal.direction : "unavailable", astro_confidence: typeof astroSignal?.confidence === "number" ? astroSignal.confidence : 0 }) }, RESEARCH_ENGINE_TIMEOUT_MS);
  if (!response.ok) throw new Error(`Fusion engine returned ${response.status}`);
  return await response.json() as Record<string, unknown>;
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(securityMiddleware);
  app.use(requestLogger);
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/ready", async (_req, res) => {
    try {
      const response = await fetch(`${ASTRO_ENGINE_URL}/health`, { signal: AbortSignal.timeout(1500) });
      if (!response.ok) throw new Error(`engine:${response.status}`);
      res.json({ status: "ready", dependencies: { researchEngine: "ok" } });
    } catch {
      res.status(503).json({ status: "not_ready", dependencies: { researchEngine: "unavailable" } });
    }
  });
  app.use("/api/analysis", rateLimit(20));
  app.use("/api/agent", rateLimit(10));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.get("/api/market/symbols", (_req, res) => res.json({ symbols: MARKET_SYMBOLS }));
  app.get("/api/market/quotes", async (req, res) => {
    const requested = String(req.query.symbols ?? "INFY,RELIANCE,TCS").split(",").map((value) => value.trim().toUpperCase()).filter(Boolean);
    const symbols = MARKET_SYMBOLS.filter((item) => requested.includes(item.symbol));
    if (symbols.length === 0) return res.status(400).json({ error: "Provide at least one supported NSE symbol." });
    try {
      const quotes = await Promise.all(symbols.map(getQuote));
      res.set("Cache-Control", "public, max-age=30").json({ quotes, fetchedAt: new Date().toISOString() });
    } catch (error) {
      console.error("[Market] Provider error:", error);
      res.status(upstreamFailureStatus(error)).json({ error: "Live market data is temporarily unavailable." });
    }
  });
  app.post("/api/analysis/kundli", async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, string>;
      const profile = {
        birthDate: body.birthDate || body.birth_date || "",
        birthTime: body.birthTime || body.birth_time || "",
        place: body.place || "",
        name: body.name || "",
        latitude: body.latitude,
        longitude: body.longitude,
        timezone: body.timezone,
        numerologySystem: body.numerologySystem || "Pythagorean",
      };
      const result = await requestKundli(profile);
      if (!result) return res.status(422).json({ error: "Birth date, birth time, and birth place are required." });
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Kundli calculation failed.";
      const status = (error as Error & { status?: number }).status;
      if (status === 422 || message.toLowerCase().includes("place") || message.toLowerCase().includes("resolve") || message.toLowerCase().includes("timezone") || message.toLowerCase().includes("birth")) {
        return res.status(422).json({ error: message });
      }
      const isOffline = error instanceof TypeError && error.message.toLowerCase().includes("fetch failed");
      res.status(status === 504 ? 504 : upstreamFailureStatus(error)).json({
        error: isOffline
          ? "The astrology engine is offline. Start the app with pnpm dev to run both services, then retry your chart."
          : "The astrology engine could not calculate this chart. Check the birth details, then try again.",
      });
    }
  });
  app.post("/api/analysis/personalized", async (req, res) => {
    const symbol = typeof req.body?.symbol === "string" ? req.body.symbol.toUpperCase() : "";
    const profile = req.body?.profile && typeof req.body.profile === "object" ? Object.fromEntries(Object.entries(req.body.profile).filter(([, value]) => typeof value === "string").map(([key, value]) => [key, String(value).slice(0, 120)])) : {};
    if (!MARKET_SYMBOLS.some(item => item.symbol === symbol)) return res.status(400).json({ error: "Unsupported stock symbol." });
    try {
      const result = await requestDeterministicAlignment(symbol, profile);
      if (!result) return res.status(422).json({ error: "Birth date, birth time, and birth place are required for deterministic alignment." });
      res.set("Cache-Control", "no-store").json(result);
    } catch (error) {
      console.error("[Astro Engine] Alignment error:", error);
      res.status(upstreamFailureStatus(error)).json({ error: "The deterministic astro engine is unavailable or the birth place needs coordinates." });
    }
  });
  app.get("/api/analysis/technical", async (req, res) => {
    const symbol = String(req.query.symbol ?? "").toUpperCase();
    const directoryItem = MARKET_SYMBOLS.find(item => item.symbol === symbol);
    if (!directoryItem) return res.status(400).json({ error: "Unsupported stock symbol." });
    try {
      const result = await requestTechnicalAnalysis(directoryItem);
      res.set("Cache-Control", "no-store").json(result);
    } catch (error) {
      console.error("[Technical Engine] Analysis error:", error);
      res.status(upstreamFailureStatus(error)).json({ error: "Technical analysis is unavailable or the market history is insufficient." });
    }
  });
  app.get("/api/analysis/ml", async (req, res) => {
    const symbol = String(req.query.symbol ?? "").toUpperCase();
    const directoryItem = MARKET_SYMBOLS.find(item => item.symbol === symbol);
    if (!directoryItem) return res.status(400).json({ error: "Unsupported stock symbol." });
    try {
      const result = await requestMLAnalysis(directoryItem);
      res.set("Cache-Control", "no-store").json(result);
    } catch (error) {
      console.error("[ML Engine] Analysis error:", error);
      res.status(upstreamFailureStatus(error)).json({ error: "The walk-forward ML baseline is unavailable or the market history is insufficient." });
    }
  });
  app.get("/api/analysis/news", async (req, res) => {
    const symbol = String(req.query.symbol ?? "").toUpperCase();
    const directoryItem = MARKET_SYMBOLS.find(item => item.symbol === symbol);
    if (!directoryItem) return res.status(400).json({ error: "Unsupported stock symbol." });
    try {
      const result = await requestNewsAnalysis(directoryItem);
      res.set("Cache-Control", "public, max-age=300").json(result);
    } catch (error) {
      console.error("[News Engine] Analysis error:", error);
      res.status(upstreamFailureStatus(error)).json({ error: "News analysis is temporarily unavailable." });
    }
  });
  app.post("/api/analysis/fusion", async (req, res) => {
    const symbol = typeof req.body?.symbol === "string" ? req.body.symbol.toUpperCase() : "";
    const directoryItem = MARKET_SYMBOLS.find(item => item.symbol === symbol);
    if (!directoryItem) return res.status(400).json({ error: "Unsupported stock symbol." });
    const profile = req.body?.profile && typeof req.body.profile === "object" ? Object.fromEntries(Object.entries(req.body.profile).filter(([, value]) => typeof value === "string").map(([key, value]) => [key, String(value).slice(0, 120)])) : {};
    try {
      const result = await requestFusionAnalysis(directoryItem, profile);
      res.set("Cache-Control", "no-store").json(result);
    } catch (error) {
      console.error("[Fusion Engine] Analysis error:", error);
      res.status(upstreamFailureStatus(error)).json({ error: "Fusion analysis is temporarily unavailable." });
    }
  });
  app.post("/api/agent/research", async (req, res) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    if (prompt.length < 3) return res.status(400).json({ error: "Tell the agent what you want to compare or understand." });
    if (req.body?.conversation !== undefined && !Array.isArray(req.body.conversation)) {
      return res.status(400).json({ error: "Conversation history must be a list of user and assistant messages." });
    }
    const conversation: Array<{ role: "user" | "assistant"; content: string }> = [];
    for (const item of (Array.isArray(req.body?.conversation) ? req.body.conversation : []).slice(-16)) {
      if (!item || typeof item !== "object" || !["user", "assistant"].includes(item.role) || typeof item.content !== "string" || !item.content.trim()) {
        return res.status(400).json({ error: "Conversation messages require a user or assistant role and non-empty text." });
      }
      conversation.push({ role: item.role, content: item.content.trim().slice(0, 500) });
    }
    const profile = req.body?.profile && typeof req.body.profile === "object" ? Object.fromEntries(Object.entries(req.body.profile).filter(([, value]) => typeof value === "string").map(([key, value]) => [key, String(value).slice(0, 120)])) : {};
    const symbols = Array.isArray(req.body?.symbols) ? req.body.symbols.filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.toUpperCase()) : [];
    try {
      const result = await runAstroStocksAgent({ prompt, symbols, profile, conversation }, {
        invokeLLM,
        getQuote,
        requestAlignment: requestDeterministicAlignment,
        requestTechnical: requestTechnicalAnalysis,
        requestML: requestMLAnalysis,
        requestNews: requestNewsAnalysis,
        requestFusion: requestFusionAnalysis,
        getConfigurationErrors: getLLMConfigurationErrors,
      });
      res.set("Cache-Control", "no-store").status(result.status === "complete" ? 200 : result.providerStatus).json(result);
    } catch (error) {
      console.error("[Agent] Research run failed:", error);
      res.status(providerFailureStatus(error)).json({
        status: "degraded",
        reason: "Research request could not be completed",
        detail: error instanceof Error ? error.message : "An unexpected research error occurred.",
        engineResultsAvailable: false,
      });
    }
  });
  registerOAuthRoutes(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server);
  else serveStatic(app);
  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}
startServer().catch(error => { console.error(error); process.exit(1); });
