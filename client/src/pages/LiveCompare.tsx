import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, ChevronDown, Clock3, GitCompareArrows, LoaderCircle, Plus, RefreshCw, Search, Sparkles, TriangleAlert, X } from "lucide-react";
import AppShell from "@/components/AppShell";
import AgentPanel from "@/components/AgentPanel";
import PriceChart from "@/components/PriceChart";
import { demoProfile } from "@/data/astrostocks";
import { MARKET_SYMBOLS, type MarketQuote } from "@shared/market";
import type { PersonalAlignmentResponse } from "@shared/astro";
import type { TechnicalResponse } from "@shared/technical";
import type { MLResponse } from "@shared/ml";
import type { NewsSentimentResponse } from "@shared/news";
import type { FusionResponse } from "@shared/fusion";

const initialSymbols = ["INFY", "RELIANCE", "TCS"];
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

export default function LiveCompare() {
  const [selected, setSelected] = useState<string[]>(initialSymbols);
  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [fetchedAt, setFetchedAt] = useState("");
  const [profile, setProfile] = useState({ birthDate: demoProfile.birthDate, birthTime: demoProfile.birthTime, place: demoProfile.place, rashi: "", nakshatra: "", dasha: "", lifePath: "", numerologySystem: demoProfile.numerologySystem });
  const [alignments, setAlignments] = useState<Record<string, PersonalAlignmentResponse>>({});
  const [alignmentError, setAlignmentError] = useState("");
  const [technicals, setTechnicals] = useState<Record<string, TechnicalResponse>>({});
  const [mlSignals, setMlSignals] = useState<Record<string, MLResponse>>({});
  const [newsSignals, setNewsSignals] = useState<Record<string, NewsSentimentResponse>>({});
  const [fusions, setFusions] = useState<Record<string, FusionResponse>>({});

  useEffect(() => {
    const loadProfile = () => {
      const raw = localStorage.getItem("astro-profile");
      if (!raw) return;
      try { const parsed = JSON.parse(raw) as Record<string, string>; setProfile((prev) => ({ ...prev, ...parsed, rashi: parsed.rashi || "", nakshatra: parsed.nakshatra || "", lifePath: parsed.lifePath || "" })); } catch { /* keep the safe default */ }
    };
    loadProfile();
    window.addEventListener("astro-profile-updated", loadProfile);
    return () => window.removeEventListener("astro-profile-updated", loadProfile);
  }, []);

  const fetchQuotes = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    try {
      const response = await fetch(`/api/market/quotes?symbols=${selected.join(",")}`, { headers: { Accept: "application/json" } });
      const payload = await response.json() as { quotes?: MarketQuote[]; fetchedAt?: string; error?: string };
      if (!response.ok || !payload.quotes) throw new Error(payload.error ?? "Live quotes are unavailable.");
      setQuotes(payload.quotes);
      setFetchedAt(payload.fetchedAt ?? new Date().toISOString());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live quotes are unavailable.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selected]);

  useEffect(() => {
    void fetchQuotes();
    const interval = window.setInterval(() => void fetchQuotes(true), 60_000);
    return () => window.clearInterval(interval);
  }, [fetchQuotes]);
  useEffect(() => {
    if (!quotes.length) return;
    let cancelled = false;
    const loadAlignments = async () => {
      try {
        const results = await Promise.all(quotes.map(async (quote) => {
          const response = await fetch("/api/analysis/personalized", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ symbol: quote.symbol, profile }) });
          const payload = await response.json() as PersonalAlignmentResponse & { error?: string };
          if (!response.ok) throw new Error(payload.error ?? `Could not calculate ${quote.symbol} alignment.`);
          if (!payload.personal_alignment?.component_availability || !Array.isArray(payload.personal_alignment.limitations)) {
            throw new Error("The research engine needs a restart/update before its current alignment can be shown.");
          }
          return [quote.symbol, payload] as const;
        }));
        if (!cancelled) { setAlignments(Object.fromEntries(results)); setAlignmentError(""); }
      } catch (err) {
        if (!cancelled) setAlignmentError(err instanceof Error ? err.message : "Deterministic alignment is unavailable.");
      }
    };
    void loadAlignments();
    return () => { cancelled = true; };
  }, [quotes, profile]);
  useEffect(() => {
    if (!quotes.length) return;
    let cancelled = false;
    const loadTechnicals = async () => {
      const results = await Promise.all(quotes.map(async (quote) => {
        try {
          const response = await fetch(`/api/analysis/technical?symbol=${quote.symbol}`, { headers: { Accept: "application/json" } });
          if (!response.ok) return null;
          return [quote.symbol, await response.json() as TechnicalResponse] as [string, TechnicalResponse];
        } catch { return null; }
      }));
      if (!cancelled) { const entries = results.filter((value): value is [string, TechnicalResponse] => value !== null); setTechnicals(Object.fromEntries(entries)); }
    };
    void loadTechnicals();
    return () => { cancelled = true; };
  }, [quotes]);
  useEffect(() => {
    if (!quotes.length) return;
    let cancelled = false;
    const loadML = async () => {
      const results = await Promise.all(quotes.map(async (quote) => {
        try {
          const response = await fetch(`/api/analysis/ml?symbol=${quote.symbol}`, { headers: { Accept: "application/json" } });
          if (!response.ok) return null;
          return [quote.symbol, await response.json() as MLResponse] as [string, MLResponse];
        } catch { return null; }
      }));
      if (!cancelled) setMlSignals(Object.fromEntries(results.filter((value): value is [string, MLResponse] => value !== null)));
    };
    void loadML();
    return () => { cancelled = true; };
  }, [quotes]);
  useEffect(() => {
    if (!quotes.length) return;
    let cancelled = false;
    const loadNews = async () => {
      const results = await Promise.all(quotes.map(async (quote) => {
        try {
          const response = await fetch(`/api/analysis/news?symbol=${quote.symbol}`, { headers: { Accept: "application/json" } });
          if (!response.ok) return null;
          return [quote.symbol, await response.json() as NewsSentimentResponse] as [string, NewsSentimentResponse];
        } catch { return null; }
      }));
      if (!cancelled) setNewsSignals(Object.fromEntries(results.filter((value): value is [string, NewsSentimentResponse] => value !== null)));
    };
    void loadNews();
    return () => { cancelled = true; };
  }, [quotes]);
  useEffect(() => {
    if (!quotes.length) return;
    let cancelled = false;
    const loadFusion = async () => {
      const results = await Promise.all(quotes.map(async (quote) => {
        try {
          const response = await fetch("/api/analysis/fusion", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ symbol: quote.symbol, profile }) });
          if (!response.ok) return null;
          return [quote.symbol, await response.json() as FusionResponse] as [string, FusionResponse];
        } catch { return null; }
      }));
      if (!cancelled) setFusions(Object.fromEntries(results.filter((value): value is [string, FusionResponse] => value !== null)));
    };
    void loadFusion();
    return () => { cancelled = true; };
  }, [quotes, profile]);

  const suggestions = useMemo(() => MARKET_SYMBOLS.filter((item) => !selected.includes(item.symbol) && `${item.symbol} ${item.company}`.toLowerCase().includes(search.toLowerCase())).slice(0, 5), [search, selected]);
  const leader = quotes.reduce<MarketQuote | null>((best, quote) => !best || quote.changePercent > best.changePercent ? quote : best, null);
  const rawStates = quotes.map((quote) => String(quote.marketState || "UNKNOWN").toUpperCase());
  const hasRegular = rawStates.some((s) => s === "REGULAR" || s === "OPEN");
  const hasDelayed = rawStates.some((s) => s === "DELAYED" || s === "POST" || s === "PRE");
  const allClosed = rawStates.length > 0 && rawStates.every((s) => s === "CLOSED" || s === "PREPRE" || s === "POSTPOST");
  let marketStateLabel = "UNKNOWN";
  let isLive = false;
  if (hasRegular) {
    marketStateLabel = "LIVE · REGULAR";
    isLive = true;
  } else if (hasDelayed) {
    marketStateLabel = "DELAYED";
  } else if (allClosed) {
    marketStateLabel = "CLOSED";
  } else if (rawStates.length) {
    marketStateLabel = rawStates[0] || "UNKNOWN";
  }

  const toggleSymbol = (symbol: string) => {
    setSelected((current) => current.includes(symbol) ? current.length > 1 ? current.filter((item) => item !== symbol) : current : current.length < 4 ? [...current, symbol] : current);
  };

  return <AppShell activePath="/compare" pageEyebrow="Live comparison">
    <section className="live-hero"><div><div className="live-kicker">{isLive ? <span className="pulse-dot" /> : null} NSE {marketStateLabel}<span className="vedic-divider">ॐ</span> राशि · नक्षत्र · ग्रह</div><h1>Your market,<br /><em>in real time.</em></h1><p className="lede">Compare Indian stocks side by side with live prices, momentum, and a personalized Vedic alignment lens.</p></div><div className="live-hero-orbit"><div className="orbit-glow" /><div className="hero-orbit-ring one" /><div className="hero-orbit-ring two" /><div className="hero-orbit-core"><GitCompareArrows size={27} /></div><span className="hero-node a" /><span className="hero-node b" /><span className="hero-node c" /></div></section>
    <AgentPanel symbols={selected} />

    <section className="compare-toolbar"><div className="compare-title"><GitCompareArrows size={16} /><span>Compare stocks</span><strong>{selected.length}/4</strong></div><div className="stock-picker"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Add NSE stock…" aria-label="Add NSE stock" /><ChevronDown size={15} />{search && suggestions.length > 0 && <div className="search-results">{suggestions.map((item) => <button type="button" key={item.symbol} onClick={() => { toggleSymbol(item.symbol); setSearch(""); }}><span className="ticker-mini">{item.symbol.slice(0, 2)}</span><span><strong>{item.symbol}</strong><small>{item.company}</small></span><Plus size={14} /></button>)}</div>}</div><button className="refresh-button" type="button" onClick={() => void fetchQuotes(true)} disabled={refreshing}>{refreshing ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />} Refresh</button></section>
    <div className="selected-chips">{selected.map((symbol) => <button type="button" key={symbol} className="selected-chip" onClick={() => toggleSymbol(symbol)}>{symbol}<X size={12} /></button>)}<span className="chip-hint">Choose up to four stocks to compare</span></div>

    {(error || alignmentError) && <div className="live-alert"><TriangleAlert size={16} /><span>{error || alignmentError} <small>Check the profile inputs and try refresh again.</small></span></div>}
    <section className="live-grid">{loading ? <div className="loading-panel"><LoaderCircle size={22} className="spin" /><span>Connecting to live market data…</span></div> : quotes.map((quote, index) => <QuoteCard key={quote.symbol} quote={quote} rank={index} alignment={alignments[quote.symbol]} technical={technicals[quote.symbol]} ml={mlSignals[quote.symbol]} news={newsSignals[quote.symbol]} fusion={fusions[quote.symbol]} />)}</section>

    <section className="live-footer-row"><div className="live-source"><span className="source-check"><Activity size={14} /></span><div><strong>Live market feed</strong><span>Yahoo Finance · NSE symbols · refreshes every 60 seconds</span></div></div><div className="last-updated"><Clock3 size={13} /> Last sync {fetchedAt ? new Date(fetchedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"}{leader && <span className="leader-note"> · {leader.symbol} leads the selected basket</span>}</div></section>
    <div className="live-disclaimer"><Sparkles size={14} /><span>Astro alignment is a belief-based personalization layer. Prices and market statistics are live; no output is a guaranteed prediction or investment advice.</span></div>
  </AppShell>;
}

function FusionRead({ fusion }: { fusion?: FusionResponse }) {
  const quantitative = fusion?.quantitative;
  const overlay = fusion?.personalizedOverlay;
  const consensus = fusion?.consensus;
  const lenses = fusion?.lenses;
  return (
    <div className="fusion-read">
      <span>FUSION · {quantitative?.calculationVersion ?? "CALCULATING"}</span>
      <div className="fusion-lanes">
        <strong>
          {quantitative?.score == null
            ? "Building consensus…"
            : `${quantitative.direction} · ${quantitative.score >= 0 ? "+" : ""}${quantitative.score.toFixed(2)}`}
        </strong>
        <b>
          {consensus
            ? consensus.summary
            : overlay?.available
              ? `${overlay.direction} · Vedic overlay`
              : "Vedic overlay unavailable"}
        </b>
      </div>
      <small>
        {quantitative
          ? `${quantitative.availableCount}/4 empirical inputs · confidence ${quantitative.confidence.toFixed(2)} · Vedic overlay is excluded from the empirical score.${consensus ? ` Overall: ${consensus.direction}${consensus.dispersion != null ? ` · dispersion ${consensus.dispersion}` : ""}.` : ""}`
          : "Market, technical, ML, and news components are being fused."}
      </small>
      {lenses && lenses.length > 0 && (
        <small style={{ display: "block", marginTop: 4 }}>
          {lenses
            .filter((l) => l.available)
            .map((l) => `${l.key}: ${l.direction}`)
            .join(" · ")}
        </small>
      )}
    </div>
  );
}

function QuoteCard({ quote, rank, alignment, technical, ml, news, fusion }: { quote: MarketQuote; rank: number; alignment?: PersonalAlignmentResponse; technical?: TechnicalResponse; ml?: MLResponse; news?: NewsSentimentResponse; fusion?: FusionResponse }) {
  const astro = alignment?.personal_alignment;
  const user = alignment?.user_profile;
  const positive = quote.change >= 0;
  const [whyOpen, setWhyOpen] = useState(false);

  return (
    <article className="quote-card" style={{ "--card-delay": `${rank * 90}ms` } as React.CSSProperties}>
      <div className="quote-card-top">
        <div className="ticker-block"><span className="ticker-symbol">{quote.symbol}</span><span className="ticker-company">{quote.company}</span></div>
        <span className={`market-state ${quote.marketState === "REGULAR" ? "open" : "closed"}`}><span />{quote.marketState === "REGULAR" ? "LIVE" : "CLOSED"}</span>
      </div>
      <FusionRead fusion={fusion} />
      <div className="quote-main">
        <div><span className="quote-price">{money.format(quote.price)}</span><span className={`quote-move ${positive ? "up" : "down"}`}>{positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{positive ? "+" : ""}{quote.change.toFixed(2)} · {positive ? "+" : ""}{quote.changePercent.toFixed(2)}%</span></div>
        <span className="sector-tag">{quote.sector}</span>
      </div>
      <PriceChart values={quote.candles.map((candle) => candle.close)} labels={quote.candles.length ? [quote.candles[0], quote.candles[Math.floor(quote.candles.length / 2)], quote.candles[quote.candles.length - 1]].map((candle) => new Date(candle.time * 1000).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })) : undefined} positive={positive} />
      <div className="quote-metrics">
        <div><span>Day range</span><strong>{quote.dayLow ? money.format(quote.dayLow) : "—"} — {quote.dayHigh ? money.format(quote.dayHigh) : "—"}</strong></div>
        <div><span>Volume</span><strong>{quote.volume ? compact.format(quote.volume) : "—"}</strong></div>
        <div><span>52W range</span><strong>{quote.fiftyTwoWeekLow ? money.format(quote.fiftyTwoWeekLow) : "—"} — {quote.fiftyTwoWeekHigh ? money.format(quote.fiftyTwoWeekHigh) : "—"}</strong></div>
      </div>
      <div className="technical-read">
        <span>TECHNICAL · {technical?.signal.calculation_version ?? "CALCULATING"}</span>
        <strong>{technical ? `${technical.signal.direction.replaceAll("_", " ")} · ${technical.signal.score >= 0 ? "+" : ""}${technical.signal.score.toFixed(2)}` : "Calculating indicators…"}</strong>
        <small>{technical ? `RSI ${technical.signal.indicators.rsi_14?.toFixed(1) ?? "—"} · EMA ${technical.signal.indicators.ema_12 && technical.signal.indicators.ema_26 ? (technical.signal.indicators.ema_12 > technical.signal.indicators.ema_26 ? "12 above 26" : "12 below 26") : "insufficient history"} · confidence ${technical.signal.confidence.toFixed(2)}` : "OHLCV history is being normalized."}</small>
      </div>
      <div className="ml-read">
        <span>ML BASELINE · {ml?.signal.model ?? "CALCULATING"}</span>
        <strong>{ml?.signal.probability_up == null ? "Calculating walk-forward probability…" : `${ml.signal.direction} · ${(ml.signal.probability_up * 100).toFixed(1)}% up probability`}</strong>
        <small>{ml ? `${ml.signal.validation_accuracy == null ? "insufficient validation" : `walk-forward accuracy ${(ml.signal.validation_accuracy * 100).toFixed(1)}%`} · ${ml.signal.validation_points} validation points · confidence ${ml.signal.confidence.toFixed(2)}` : "Expanding-window validation is running."}</small>
      </div>
      <div className="news-read">
        <span>NEWS · {news?.signal.calculationVersion ?? "CALCULATING"}</span>
        <strong>{news ? `${news.signal.label.replaceAll("_", " ")} · ${news.signal.score == null ? "no signal" : `${news.signal.score >= 0 ? "+" : ""}${news.signal.score.toFixed(2)}`}` : "Fetching recent headlines…"}</strong>
        <small>{news ? `${news.signal.itemCount} source-attributed headlines · ${news.provenance.source} · confidence ${news.signal.confidence.toFixed(2)}` : "Preserving publisher, URL, and publication time."}</small>
      </div>
      <div className="astro-read">
        <div className="astro-read-mark"><Sparkles size={15} /></div>
        <div>
          <span>{astro ? `DETERMINISTIC VEDIC · ${user?.rashi.toUpperCase()} · ${astro.ruleset_version}` : "DETERMINISTIC VEDIC · CALCULATING"}</span>
          <strong>{astro ? `${astro.favourability} · ${astro.direction}` : "Calculating alignment…"}</strong>
          <small>{astro ? `${user?.nakshatra} · ${user?.dasha.mahadasha}/${user?.dasha.antardasha} · ${astro.supporting_factors.length} supporting factors · confidence ${astro.confidence.toFixed(2)}` : "Swiss Ephemeris Kundli, dasha, numerology, and stock profile are running."}</small>
        </div>
        <b>{astro ? astro.score.toFixed(2) : "—"}</b>
      </div>
      {astro && (
        <>
          <button type="button" className="why-toggle" onClick={() => setWhyOpen((open) => !open)}>Why this alignment? <ChevronDown size={13} className={whyOpen ? "why-open" : ""} /></button>
          {whyOpen && (
            <div className="why-alignment">
              <div className="why-components">
                {Object.entries(astro.components).map(([key, value]) => {
                  const available = astro.component_availability[key as keyof typeof astro.component_availability];
                  return <div key={key}><span>{key.replaceAll("_", " ")}</span><strong className={available ? value >= 0 ? "positive-factor" : "negative-factor" : ""}>{available ? `${value >= 0 ? "+" : ""}${value.toFixed(2)}` : "Unavailable"}</strong></div>;
                })}
              </div>
              {astro.limitations.map((limitation) => <p key={limitation}>{limitation}</p>)}
              <p>Ruleset {astro.ruleset_version} · Numerology {astro.numerology_version} · {alignment.provenance.ephemeris_version} · {alignment.provenance.input_precision.stock_reference} stock reference.</p>
            </div>
          )}
        </>
      )}
    </article>
  );
}
