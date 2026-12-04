import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Clock3, ExternalLink, Info, LoaderCircle, RefreshCw, TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import type { FusionResponse } from "@shared/fusion";
import type { MarketQuote, MarketSymbol } from "@shared/market";
import AppShell from "@/components/AppShell";
import PriceChart from "@/components/PriceChart";
import { readWatchlist } from "@/lib/watchlist";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export default function Dashboard() {
  const [symbols, setSymbols] = useState<MarketSymbol[]>(readWatchlist);
  const [hasAstroProfile, setHasAstroProfile] = useState(false);
  const [profile, setProfile] = useState<Record<string, unknown>>({});
  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [fetchedAt, setFetchedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => {
    const syncProfile = () => {
      try {
        const stored = JSON.parse(localStorage.getItem("astro-profile") ?? "null") as Record<string, unknown> | null;
        const ready = stored?.calculatedByEngine === true && Boolean(stored.birthDate && stored.birthTime && stored.place && stored.rashi);
        setHasAstroProfile(ready);
        setProfile(ready ? {
          birthDate: stored?.birthDate,
          birthTime: stored?.birthTime,
          place: stored?.place,
          numerologySystem: stored?.numerologySystem,
          rashi: stored?.rashi,
          nakshatra: stored?.nakshatra,
          dasha: stored?.dasha,
          lifePath: stored?.lifePath,
          calculatedByEngine: true,
        } : {});
      } catch {
        setHasAstroProfile(false);
        setProfile({});
      }
    };
    syncProfile();
    window.addEventListener("astro-profile-updated", syncProfile);
    window.addEventListener("storage", syncProfile);
    return () => {
      window.removeEventListener("astro-profile-updated", syncProfile);
      window.removeEventListener("storage", syncProfile);
    };
  }, []);

  useEffect(() => {
    const syncWatchlist = () => setSymbols(readWatchlist());
    window.addEventListener("astro-watchlist-updated", syncWatchlist);
    window.addEventListener("storage", syncWatchlist);
    return () => {
      window.removeEventListener("astro-watchlist-updated", syncWatchlist);
      window.removeEventListener("storage", syncWatchlist);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const load = async (manual = false) => {
      if (manual) setRefreshing(true);
      if (!manual) setLoading(true);
      setError("");
      if (!symbols.length) {
        setQuotes([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const response = await fetch(`/api/market/quotes?symbols=${symbols.join(",")}`, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const payload = await response.json() as { quotes?: MarketQuote[]; fetchedAt?: string; error?: string };
        if (!response.ok || !payload.quotes) throw new Error(payload.error ?? "Live market data is unavailable.");
        setQuotes(payload.quotes);
        setFetchedAt(payload.fetchedAt ?? "");
        setLoading(false);
        setRefreshing(false);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Live market data is unavailable.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };
    void load();
    const interval = window.setInterval(() => void load(true), 60_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [symbols, refreshCount]);

  const advancing = useMemo(() => quotes.filter((quote) => quote.changePercent > 0).length, [quotes]);
  const declining = useMemo(() => quotes.filter((quote) => quote.changePercent < 0).length, [quotes]);

  return (
    <AppShell activePath="/" pageEyebrow="Vedic stock research">
      <section className="dashboard-heading">
        <div>
          <p className="page-kicker"><Activity size={13} /> ASTROSTOCKS · VEDIC STOCK RESEARCH</p>
          <h1>Stocks through your<br />Vedic lens.</h1>
          <p className="page-lede">Choose an NSE stock and compare its calculated Vedic alignment with live market evidence. Your birth chart must be calculated first; no sample profile is used.</p>
        </div>
        <div className="dashboard-actions">
          <span className="dashboard-sync"><Clock3 size={13} />{fetchedAt ? `Updated ${new Date(fetchedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : "Waiting for market data"}</span>
          <button className="refresh-button" type="button" onClick={() => setRefreshCount((count) => count + 1)} disabled={refreshing}>
            {refreshing ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />} Refresh
          </button>
        </div>
      </section>

      <section className="dashboard-metrics" aria-label="Your analysis setup">
        <div className="dashboard-metric"><span>STEP 1 · YOUR BIRTH CHART</span><strong>{hasAstroProfile ? "READY" : "SET UP"}</strong><p>{hasAstroProfile ? "Engine calculated · stored in this browser" : "Required for a personal Vedic reading"}</p></div>
        <div className="dashboard-metric"><span>STEP 2 · YOUR STOCKS</span><strong>{symbols.length}</strong><p>Supported NSE companies in your watchlist</p></div>
        <div className="dashboard-metric"><span>STEP 3 · YOUR READING</span><strong>VEDIC + MARKET</strong><p>Personal alignment shown separately from market evidence</p></div>
        <div className="dashboard-metric"><span>TODAY · WATCHLIST</span><strong><i className="positive-value">{advancing} up</i> · <i className="negative-value">{declining} down</i></strong><p>Daily price movement, not an astrology prediction</p></div>
      </section>

      {!hasAstroProfile && <div className="dashboard-alert"><Info size={16} /><span>Start by calculating your birth chart. Your details stay in this browser and are sent to the astrology engine only when you request a calculation.</span><Link href="/kundli">Set up my birth chart</Link></div>}

      {error && <div className="dashboard-alert" role="alert"><TriangleAlert size={16} /><span>{error}</span><Link href="/markets">Open Markets</Link></div>}

      <div className="dashboard-section-heading">
        <div><p className="page-kicker">CHOOSE WHAT TO ANALYZE</p><h2>Your watchlist</h2></div>
        <Link href="/watchlist" className="dashboard-link">Add or remove stocks <ExternalLink size={13} /></Link>
      </div>

      {loading ? <div className="dashboard-empty"><LoaderCircle size={21} className="spin" /><span>Loading quotes and research evidence…</span></div>
        : quotes.length ? <section className="dashboard-grid" aria-live="polite">
          {quotes.map((quote) => <StockResearchCard key={quote.symbol} quote={quote} profile={profile} hasAstroProfile={hasAstroProfile} />)}
        </section>
          : <div className="dashboard-empty"><Info size={20} /><span>Your watchlist is empty. Add a supported NSE stock to start monitoring live data.</span><Link href="/watchlist">Add stocks</Link></div>}

      <section className="dashboard-disclosure">
        <Info size={16} />
        <p><strong>How to read this:</strong> Vedic alignment is a belief-based interpretation of your calculated birth chart and the stock reference chart. It is not a validated way to predict returns. Price and technical evidence are shown separately and can also be incomplete.</p>
      </section>
      <div className="dashboard-bottom-links"><Link href="/markets">Open full market analysis <ExternalLink size={13} /></Link><Link href="/research">Ask the research agent <ExternalLink size={13} /></Link><Link href="/kundli">View personal Kundli <ExternalLink size={13} /></Link></div>
    </AppShell>
  );
}

function StockResearchCard({ quote, profile, hasAstroProfile }: { quote: MarketQuote; profile: Record<string, unknown>; hasAstroProfile: boolean }) {
  const [fusion, setFusion] = useState<FusionResponse>();
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState("");
  const contributions = fusion?.quantitative.contributions.filter((item) => item.available && item.score !== null) ?? [];
  const bullish = contributions.filter((item) => item.contribution > 0);
  const bearish = contributions.filter((item) => item.contribution < 0);
  const dailyChangeUp = quote.changePercent >= 0;
  const overlay = fusion?.personalizedOverlay;
  const exchangeLabel = quote.exchange === "NSI" ? "NSE" : quote.exchange;

  const runResearch = async () => {
    setResearchLoading(true);
    setResearchError("");
    try {
      const response = await fetch("/api/analysis/fusion", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ symbol: quote.symbol, ...(hasAstroProfile ? { profile } : {}) }),
      });
      const payload = await response.json() as FusionResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? `Research data for ${quote.symbol} is unavailable.`);
      setFusion(payload);
    } catch (cause) {
      setResearchError(cause instanceof Error ? cause.message : "Research data is unavailable.");
    } finally {
      setResearchLoading(false);
    }
  };

  return (
    <article className="dashboard-stock-card">
      <div className="dashboard-stock-top">
        <div><span className="dashboard-ticker">{quote.symbol} <i>·</i> {exchangeLabel || "NSE"}</span><h3>{quote.company}</h3><span className="dashboard-sector">{quote.sector}</span></div>
        <span className="research-status">{hasAstroProfile ? "READY" : "SET UP"}<small>{hasAstroProfile ? "VEDIC PROFILE ACTIVE" : "BIRTH CHART NEEDED"}</small></span>
      </div>
      <div className="dashboard-price-row">
        <strong>{money.format(quote.price)}</strong>
        <span className={dailyChangeUp ? "positive-value" : "negative-value"}>{dailyChangeUp ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{quote.changePercent >= 0 ? "+" : ""}{quote.changePercent.toFixed(2)}%</span>
      </div>
      <p className="dashboard-price-asof">Daily change {quote.change >= 0 ? "+" : ""}{money.format(quote.change)} · quote time {new Date(quote.asOf).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
      {quote.candles.length > 1 && <div className="dashboard-chart"><PriceChart values={quote.candles.slice(-30).map((candle) => candle.close)} positive={dailyChangeUp} labels={["30 sessions", "20", "10", "Latest"]} /></div>}

      <div className="dashboard-research-summary">
        <div><span>YOUR VEDIC ALIGNMENT</span><strong>{researchLoading ? "Calculating…" : !hasAstroProfile ? "Birth chart required" : !fusion ? "Not calculated" : !overlay?.available ? "No alignment available" : overlay.direction.toUpperCase()}</strong></div>
        <small>{fusion && overlay?.available ? overlay.score === null ? "Alignment is available, but the engine returned no score." : `Personal alignment score ${overlay.score >= 0 ? "+" : ""}${overlay.score.toFixed(2)} · ${Math.round(overlay.confidence * 100)}% heuristic confidence` : !hasAstroProfile ? "Calculate your Kundli to personalize this reading." : researchLoading ? "Calculating your personal alignment…" : "Run the Vedic reading for this stock."}</small>
      </div>

      {fusion && <div className="dashboard-astro-overlay"><span>PERSONAL VEDIC READING</span><strong>{overlay?.available ? overlay.score === null ? overlay.direction : `${overlay.direction} · ${overlay.score >= 0 ? "+" : ""}${overlay.score.toFixed(2)}` : "Unavailable"}</strong><small>{overlay?.available ? "Belief-based alignment · not a return forecast" : "The engine did not return a personal alignment."}</small></div>}

      {(bullish.length > 0 || bearish.length > 0) && <div className="dashboard-evidence-grid">
        <EvidenceList title="Bullish evidence" items={bullish} positive />
        <EvidenceList title="Bearish evidence" items={bearish} positive={false} />
      </div>}
      {researchError && <p className="dashboard-source-error"><TriangleAlert size={13} /> Quantitative research unavailable: {researchError}</p>}

      {fusion && <div className="dashboard-research-summary"><div><span>MARKET EVIDENCE · SEPARATE</span><strong>{fusion.quantitative.direction === "insufficient_evidence" || fusion.quantitative.score === null ? "Insufficient evidence" : fusion.quantitative.direction.toUpperCase()}</strong></div><small>{fusion.quantitative.score === null ? "No quantitative consensus score returned." : `Score ${fusion.quantitative.score >= 0 ? "+" : ""}${fusion.quantitative.score.toFixed(2)} · ${Math.round(fusion.quantitative.confidence * 100)}% heuristic confidence`}</small></div>}
      <div className="dashboard-data-notes">
        <p><b>Fundamentals</b><span>Unavailable · no connected filings provider</span></p>
        <p><b>Price source</b><span>Yahoo Finance · {quote.yahooSymbol}</span></p>
        <p><b>Research source</b><span>{fusion?.quantitative.calculationVersion ?? "Not calculated"}{fusion?.provenance.dataTimestamp ? ` · data ${new Date(fusion.provenance.dataTimestamp).toLocaleDateString("en-IN")}` : ""}</span></p>
        {fusion?.quantitative.limitations.map((limitation) => <p key={limitation}><b>Limitation</b><span>{limitation}</span></p>)}
      </div>
      {!hasAstroProfile ? <Link href="/kundli" className="dashboard-card-link dashboard-research-button"><Activity size={13} /> Calculate my birth chart first</Link> : <button className="dashboard-card-link dashboard-research-button" type="button" onClick={() => void runResearch()} disabled={researchLoading}>{researchLoading ? <LoaderCircle size={13} className="spin" /> : <Activity size={13} />}{researchLoading ? "Calculating your reading…" : fusion ? "Refresh Vedic reading" : "Analyze this stock with Vedic astrology"}</button>}
      <Link href="/markets" className="dashboard-card-link">Open detailed analysis <ExternalLink size={13} /></Link>
    </article>
  );
}

function EvidenceList({ title, items, positive }: { title: string; items: FusionResponse["quantitative"]["contributions"]; positive: boolean }) {
  return <div className={`dashboard-evidence ${positive ? "is-positive" : "is-negative"}`}>
    <span>{title}</span>
    {items.map((item) => <p key={item.key}><b>{item.label}</b><small>{item.contribution >= 0 ? "+" : ""}{item.contribution.toFixed(3)} contribution · {Math.round(item.confidence * 100)}% confidence</small></p>)}
  </div>;
}
