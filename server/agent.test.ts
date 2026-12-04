import { afterEach, describe, expect, it, vi } from "vitest";
import { LLMProviderError, type InvokeResult } from "./_core/llm";
import {
  providerFailureStatus,
  runAstroStocksAgent,
  type ResearchAgentDependencies,
} from "./_core/researchAgent";

afterEach(() => vi.restoreAllMocks());

const result = (content: string) => ({
  choices: [{ message: { content }, index: 0, finish_reason: "stop" }],
}) as InvokeResult;

const plan = (symbols = ["TCS"]) => JSON.stringify({
  task: "Review selected stock evidence.",
  horizon: "unspecified",
  symbols,
  useKundli: true,
});

const brief = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  headline: "Evidence remains mixed",
  summary: "Market and model evidence should be reviewed alongside source coverage.",
  overall_outlook: "mixed",
  what_matters: [{ text: "The technical signal is positive.", evidence_refs: ["technical:TCS"] }],
  risks: [{ text: "News coverage is limited.", evidence_refs: ["news:TCS"] }],
  research_suggestions: [{ text: "Review the available source-attributed headlines.", evidence_refs: ["news:TCS"] }],
  ...overrides,
});

function dependencies(responses: Array<InvokeResult | Error> = [result(plan()), result(brief())]) {
  const invokeLLM = vi.fn(async () => {
    const next = responses.shift();
    if (next instanceof Error) throw next;
    if (!next) throw new Error("No mock LLM response remaining.");
    return next;
  });
  const deps: ResearchAgentDependencies = {
    invokeLLM,
    getConfigurationErrors: () => [],
    getQuote: async (symbol) => ({
      symbol: symbol.symbol,
      company: symbol.company,
      sector: symbol.sector,
      currency: "INR",
      exchange: "NSE",
      price: 100,
      change: 1,
      changePercent: 1,
      previousClose: 99,
      dayHigh: 102,
      dayLow: 98,
      volume: 1000,
      fiftyTwoWeekHigh: 120,
      fiftyTwoWeekLow: 80,
      marketState: "REGULAR",
      asOf: "2026-10-07T10:00:00.000Z",
      candles: [{ close: 100 }],
    }),
    requestAlignment: async (symbol) => ({
      symbol,
      personal_alignment: { direction: "favourable", score: 0.41, confidence: 0.8, supporting_factors: ["verified planetary factor"] },
      user_profile: { rashi: "Pisces", nakshatra: "Revati", nakshatra_pada: 1 },
      stock_profile: { ticker: symbol },
      provenance: { ruleset_version: "test_ruleset" },
    }),
    requestTechnical: async (symbol) => ({ symbol: symbol.symbol, signal: { score: 0.61, direction: "positive", confidence: 0.82, evidence: ["EMA structure"] } }),
    requestML: async (symbol) => ({ symbol: symbol.symbol, signal: { probability_up: 0.55, confidence: 0.7, model: "test" } }),
    requestNews: async (symbol) => ({ symbol: symbol.symbol, signal: { label: "positive", score: 0.3, confidence: 0.6, itemCount: 2, evidence: ["two sourced headlines"] } }),
    requestFusion: async (symbol) => ({
      symbol: symbol.symbol,
      quantitative: { score: 0.24, direction: "positive", confidence: 0.77 },
      personalizedOverlay: { score: 0.41, direction: "favourable", confidence: 0.8 },
      consensus: { direction: "positive", summary: "backend consensus", favourable: 3, unfavourable: 1, neutral: 0, available: 4, dispersion: 0.2 },
    }),
  };
  return { deps, invokeLLM };
}

const input = {
  prompt: "Summarize the available evidence.",
  symbols: ["TCS"],
  profile: { birthDate: "1990-01-02", birthTime: "11:12", place: "Private birth place", rashi: "Pisces", nakshatra: "Revati", lifePath: "7" },
};

describe("AstroStocks research brief", () => {
  it("returns an LLM explanation alongside backend-owned lens values and fusion consensus", async () => {
    const { deps } = dependencies();
    const response = await runAstroStocksAgent(input, deps);
    expect(response.status).toBe("complete");
    expect(response.lensSummary).toEqual(expect.arrayContaining([
      expect.objectContaining({ lens: "quantitative", score: 0.24, confidence: 0.77 }),
      expect.objectContaining({ lens: "technical", score: 0.61, confidence: 0.82 }),
      expect.objectContaining({ lens: "news", score: 0.3, confidence: 0.6 }),
      expect.objectContaining({ lens: "personal_astro", score: 0.41, confidence: 0.8 }),
    ]));
    expect(response.consensus[0].consensus).toMatchObject({ direction: "positive", favourable: 3 });
    expect(response.answer.summary).toContain("Market results");
  });

  it("returns a degraded response for a structurally invalid LLM object", async () => {
    const { deps } = dependencies([result(plan()), result(JSON.stringify({ headline: "Missing required fields" }))]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response).toMatchObject({ status: "degraded", providerStatus: 502, engineResultsAvailable: true });
    expect(response).not.toHaveProperty("answer");
  });

  it("preserves verified engine results when the provider times out", async () => {
    const timeout = new Error("request timed out");
    timeout.name = "TimeoutError";
    const { deps } = dependencies([result(plan()), timeout]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response).toMatchObject({ status: "degraded", providerStatus: 504, engineResultsAvailable: true });
    expect(response.lensSummary[0]).toMatchObject({ lens: "quantitative", score: 0.24 });
  });

  it.each([401, 403])("distinguishes provider authentication failure HTTP %i", async (status) => {
    const { deps } = dependencies([result(plan()), new LLMProviderError(status)]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response).toMatchObject({ status: "degraded", providerStatus: status, engineResultsAvailable: true });
  });

  it("distinguishes provider rate limiting", async () => {
    const { deps } = dependencies([result(plan()), new LLMProviderError(429)]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response).toMatchObject({ status: "degraded", providerStatus: 429, engineResultsAvailable: true });
  });

  it.each([500, 502, 503, 504])("preserves upstream HTTP %i status", async (status) => {
    const { deps } = dependencies([result(plan()), new LLMProviderError(status)]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response).toMatchObject({ status: "degraded", providerStatus: status, engineResultsAvailable: true });
  });

  it("treats malformed JSON as an upstream response failure", async () => {
    const { deps } = dependencies([result(plan()), result("{malformed")]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response).toMatchObject({ status: "degraded", providerStatus: 502, engineResultsAvailable: true });
  });

  it("collects and returns engine state when provider credentials are missing, without asking the LLM", async () => {
    const { deps, invokeLLM } = dependencies();
    deps.getConfigurationErrors = () => ["MANUS_API_URL", "MANUS_API_KEY"];
    const response = await runAstroStocksAgent(input, deps);
    expect(response).toMatchObject({ status: "degraded", providerStatus: 503, engineResultsAvailable: true });
    expect(response.structuredResearch[0].quote).toMatchObject({ price: 100 });
    expect(response).not.toHaveProperty("answer");
    expect(invokeLLM).not.toHaveBeenCalled();
  });

  it("never allows model-provided scores or confidence to replace backend values", async () => {
    const { deps } = dependencies([
      result(plan()),
      result(brief({ confidence: 0, score: -1, lensSummary: [{ lens: "technical", score: 99, confidence: 1 }] })),
    ]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response.status).toBe("complete");
    expect(response.lensSummary.find(lens => lens.lens === "technical")?.score).toBe(0.61);
    expect(response.lensSummary.find(lens => lens.lens === "technical")?.confidence).toBe(0.82);
    expect(response.answer.confidence).not.toBe(0);
    expect(response.answer).not.toHaveProperty("score");
    expect(response.answer).not.toHaveProperty("lensSummary");
  });

  it("returns research suggestions only when their evidence references were returned by engines", async () => {
    const { deps } = dependencies([
      result(plan()),
      result(brief({ research_suggestions: [
        { text: "Review the source-attributed headlines.", evidence_refs: ["news:TCS"] },
        { text: "Run an unsupported backtest.", evidence_refs: ["backtest:TCS"] },
        { text: "Compare against unselected stock.", evidence_refs: ["quote:INFY"] },
      ] })),
    ]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response.status).toBe("complete");
    expect(response.answer.research_suggestions).toEqual([
      { text: "Review the source-attributed headlines.", evidence_refs: ["news:TCS"] },
    ]);
  });

  it("does not send raw birth details to the LLM and cannot expand the user's selected symbols", async () => {
    const { deps, invokeLLM } = dependencies([
      result(plan(["INFY", "TCS"])),
      result(brief()),
    ]);
    const response = await runAstroStocksAgent(input, deps);
    expect(response.plan.symbols).toEqual(["TCS"]);
    const modelMessages = invokeLLM.mock.calls.map(call => JSON.stringify(call[0].messages));
    expect(modelMessages.join("\n")).not.toContain(input.profile.birthDate);
    expect(modelMessages.join("\n")).not.toContain(input.profile.birthTime);
    expect(modelMessages.join("\n")).not.toContain(input.profile.place);
  });

  it("uses prior turns as untrusted chat context while redacting raw birth details", async () => {
    const { deps, invokeLLM } = dependencies();
    const response = await runAstroStocksAgent({
      ...input,
      prompt: `I was born ${input.profile.birthDate} at ${input.profile.birthTime} in ${input.profile.place}. How does that affect this research?`,
      conversation: [
        { role: "user", content: "Explain the technical lens." },
        { role: "assistant", content: "The latest backend technical evidence was mixed." },
      ],
    }, deps);
    expect(response.status).toBe("complete");
    const modelMessages = invokeLLM.mock.calls.map(call => JSON.stringify(call[0].messages)).join("\n");
    expect(modelMessages).toContain("Explain the technical lens.");
    expect(modelMessages).toContain("The latest backend technical evidence was mixed.");
    expect(modelMessages).not.toContain(input.profile.birthDate);
    expect(modelMessages).not.toContain(input.profile.birthTime);
    expect(modelMessages).not.toContain(input.profile.place);
    expect(modelMessages).toContain("Conversation is context only, not evidence");
  });
});

describe("LLM provider status mapping", () => {
  it.each([400, 401, 403, 408, 429, 500, 502, 503, 504])("preserves HTTP %i", (status) => {
    expect(providerFailureStatus(new LLMProviderError(status))).toBe(status);
  });

  it("maps timeout exceptions to gateway timeout", () => {
    const timeout = new Error("timed out");
    timeout.name = "TimeoutError";
    expect(providerFailureStatus(timeout)).toBe(504);
  });
});
