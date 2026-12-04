import { useMemo, useState } from "react";
import { Activity, ArrowUpRight, Brain, Check, Compass, History, House, Info, LoaderCircle, MessageCircle, Orbit, Scale, Search, ShieldAlert, ShieldCheck, Sparkles, Star, Sun, TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import AgentPanel from "@/components/AgentPanel";
import type { PersonalAlignmentResponse } from "@shared/astro";
import type { FusionResponse } from "@shared/fusion";
import { MARKET_SYMBOLS, type MarketQuote } from "@shared/market";
import type { MLResponse } from "@shared/ml";
import type { NewsSentimentResponse } from "@shared/news";
import type { TechnicalResponse } from "@shared/technical";

type AstroFacts = {
  rashi?: string;
  nakshatra?: string;
  nakshatra_pada?: number;
  lagna?: { sign?: string } | null;
  dasha?: { mahadasha?: string; antardasha?: string };
  planetary_positions?: Record<string, { sign: string; degree: number; retrograde: boolean }>;
};

interface AstroWorkspaceProps {
  selectedStock: string | null;
  onSelectStock: (symbol: string | null) => void;
  watchlistQuotes: MarketQuote[];
  profile: AstroFacts | null;
  profileLoading: boolean;
  quote: MarketQuote | null;
  alignment: PersonalAlignmentResponse | null;
  technical: TechnicalResponse | null;
  ml: MLResponse | null;
  news: NewsSentimentResponse | null;
  fusion: FusionResponse | null;
  loading: boolean;
  errors: string[];
  pendingSources: Record<"quote" | "alignment" | "technical" | "ml" | "news" | "fusion", boolean>;
  onRetry: () => void;
}

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const signed = (value: number | null | undefined) => typeof value === "number" ? `${value > 0 ? "+" : ""}${value.toFixed(2)}` : "—";

export default function AstroWorkspace(props: AstroWorkspaceProps) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return MARKET_SYMBOLS.filter((item) => !query || `${item.symbol} ${item.company} ${item.sector}`.toLowerCase().includes(query)).slice(0, 5);
  }, [search]);
  const selected = MARKET_SYMBOLS.find((item) => item.symbol === props.selectedStock);
  const alignment = props.alignment?.personal_alignment;
  const availableMarketDirections = [props.technical?.signal.direction, props.ml?.signal.direction, props.news?.signal.label]
    .filter((direction) => Boolean(direction) && direction !== "insufficient_evidence" && direction !== "no_signal");
  const positiveMarketSignals = availableMarketDirections.filter((direction) => direction === "positive").length;
  const negativeMarketSignals = availableMarketDirections.filter((direction) => direction === "negative").length;
  const provisionalMarketDirection = positiveMarketSignals > negativeMarketSignals ? "positive" : negativeMarketSignals > positiveMarketSignals ? "negative" : "neutral";
  const marketDirection = props.fusion?.quantitative.direction ?? (availableMarketDirections.length ? provisionalMarketDirection : null);
  const hasMarketEvidence = Boolean(props.fusion?.quantitative.score !== null && props.fusion?.quantitative.score !== undefined) || availableMarketDirections.length > 0;
  const finalLabel = !hasMarketEvidence || marketDirection === "insufficient_evidence"
    ? props.pendingSources.fusion ? "Reading the evidence…" : "Incomplete evidence"
    : !alignment ? "Market-only reading"
    : marketDirection === "positive" && alignment?.direction === "favourable" && alignment.score >= 0.25
      ? "Signals align"
      : marketDirection === "negative" && alignment?.direction === "unfavourable"
        ? "Cautious signals"
        : "Mixed signals";
  const marketSourcePhrase = props.fusion ? "Market evidence is" : `Available market signals from ${availableMarketDirections.length} source${availableMarketDirections.length === 1 ? "" : "s"} are provisionally`;
  const marketSummary = hasMarketEvidence
    ? `${marketSourcePhrase} ${marketDirection?.replaceAll("_", " ") ?? "unavailable"}${alignment ? `, while your Vedic reading is ${alignment.favourability.toLowerCase()} and ${alignment.direction}.` : ". Set up a Kundli to add a personal Vedic reading."}`
    : props.pendingSources.fusion ? "Waiting for the current market evidence." : "The market summary is not available yet.";
  const whyItems = [
    props.technical ? `Technical indicators are ${props.technical.signal.direction.replaceAll("_", " ")}${props.technical.signal.indicators.rsi_14 != null ? ` (RSI ${props.technical.signal.indicators.rsi_14.toFixed(1)}).` : "."}` : null,
    props.ml?.signal.probability_up != null ? `The model estimates a ${Math.round(props.ml.signal.probability_up * 100)}% chance of an up move for ${props.ml.signal.horizon}.` : props.ml ? "The model did not return an up-move probability." : null,
    props.news ? `Recent news tone is ${props.news.signal.label.replaceAll("_", " ")} across ${props.news.signal.itemCount} headlines.` : null,
    alignment ? `The personal Vedic reading is ${alignment.favourability.toLowerCase()} (${alignment.direction}). This is belief-based.` : null,
  ].filter((item): item is string => Boolean(item));
  const riskItems = [
    props.ml?.signal.beats_benchmark === false ? "The model did not beat its historical comparison, so treat its estimate with care." : null,
    !props.ml && !props.pendingSources.ml ? "The ML baseline is unavailable and is not included in this summary." : null,
    (props.technical?.signal.indicators.rsi_14 ?? 0) >= 70 ? `RSI is elevated at ${props.technical?.signal.indicators.rsi_14?.toFixed(1)}; momentum may be stretched.` : null,
    !props.news ? props.pendingSources.news ? null : "News evidence is unavailable." : null,
    !props.fusion && !props.pendingSources.fusion && availableMarketDirections.length > 0 ? "The combined market summary is unavailable; this view uses the sources that did return." : null,
    alignment ? "Vedic alignment is not a scientifically validated price forecast." : "No personal Kundli reading is included.",
  ].filter((item): item is string => Boolean(item));
  const agentSymbols = Array.from(new Set([props.selectedStock, ...props.watchlistQuotes.map((quote) => quote.symbol)].filter((symbol): symbol is string => Boolean(symbol))));
  const visiblePlanets = Object.entries(props.profile?.planetary_positions ?? {}).filter(([name]) => ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"].includes(name.toLowerCase())).slice(0, 5);

  const selectStock = (symbol: string) => {
    props.onSelectStock(symbol);
    setSearch(symbol);
    setOpen(false);
  };

  return (
    <div className="astro-workspace">
      <aside className="workspace-app-sidebar">
        <Link href="/" className="workspace-brand"><span className="workspace-brand-mark"><Orbit size={31} strokeWidth={1.25} /></span><strong>AstroStocks</strong><small>Decode Markets<br />with the Stars ✦</small></Link>
        <nav aria-label="Main navigation">
          <Link href="/" className="is-active"><House size={19} /><span>Dashboard</span></Link>
          <Link href="/markets"><Compass size={19} /><span>Explore</span></Link>
          <Link href="/astro-insights"><Sparkles size={19} /><span>Astro Insights</span></Link>
          <Link href="/kundli"><Orbit size={19} /><span>My Kundli</span></Link>
          <Link href="/insights"><MessageCircle size={19} /><span>AI Insights</span></Link>
          <Link href="/watchlist"><Star size={19} /><span>Watchlist</span></Link>
          <span className="workspace-sidebar-disabled" title="History is not available yet"><History size={19} /><span>History</span></span>
        </nav>
        <div className="workspace-sidebar-bottom">
          <Link href="/kundli" className="workspace-cosmic-card"><Sun size={21} /><span>Explore your cosmic influence on markets</span><b>View your Kundli <ArrowUpRight size={13} /></b></Link>
          <Link href="/kundli" className="workspace-profile-link"><span className="workspace-profile-avatar"><Orbit size={16} /></span><span>My Kundli<small>{props.profile ? `${props.profile.rashi ?? "Chart"} · ${props.profile.nakshatra ?? "Ready"}` : "Set up your chart"}</small></span><ArrowUpRight size={14} /></Link>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="workspace-header">
          <div className="workspace-top-search">
            <Search size={18} />
            <input aria-label="Search supported NSE stocks" value={search} onFocus={() => setOpen(true)} onChange={(event) => { setSearch(event.target.value); setOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); if (event.key === "Enter" && matches[0]) selectStock(matches[0].symbol); }} placeholder="Search any NSE stock… (e.g. RELIANCE, TCS, INFY)" autoComplete="off" aria-expanded={open} aria-controls="workspace-stock-results" />
            {open && <div className="workspace-search-results" id="workspace-stock-results" role="listbox">{matches.map((item) => <button type="button" role="option" aria-selected={item.symbol === props.selectedStock} key={item.symbol} onClick={() => selectStock(item.symbol)}><strong>{item.symbol}</strong><span>{item.company} · {item.sector}</span>{item.symbol === props.selectedStock && <Check size={16} />}</button>)}</div>}
          </div>
          <Link className="workspace-upgrade" href="/kundli">Vedic setup <ArrowUpRight size={13} /></Link>
          <Link className="workspace-header-action" href="/watchlist" aria-label="Open watchlist"><Star size={20} /></Link>
        </header>
        <section className="workspace-intro">
          <p className="workspace-kicker"><Sparkles size={15} /> PERSONAL VEDIC STOCK ANALYSIS</p>
          <h1>One stock.<br /><em>Your Vedic reading.</em></h1>
          <p>Choose a stock to see how it aligns with your calculated birth chart. Open the evidence and explanation when you want more detail.</p>
        </section>

        <div className="workspace-layout">
          <aside className="workspace-sidebar">
            <section className="workspace-panel">
              <p className="workspace-step">STEP 1</p>
              <h2>Choose a stock</h2>
              {props.watchlistQuotes.length > 0 && <div className="workspace-watchlist"><p>Your watchlist</p>{props.watchlistQuotes.map((quote) => <button type="button" key={quote.symbol} className={props.selectedStock === quote.symbol ? "is-selected" : ""} onClick={() => selectStock(quote.symbol)}><span><strong>{quote.symbol}</strong><small>{quote.company}</small></span><b className={quote.changePercent >= 0 ? "up" : "down"}>{quote.changePercent >= 0 ? "+" : ""}{quote.changePercent.toFixed(2)}%</b></button>)}</div>}
            </section>

            <section className="workspace-panel workspace-profile-panel">
              <p className="workspace-step">STEP 2</p>
              <h2>Your Kundli</h2>
              {props.profileLoading ? <p className="workspace-muted"><LoaderCircle size={15} className="spin" /> Loading your saved chart…</p> : props.profile ? <>
                <div className="workspace-profile-facts"><span><small>RASHI</small><strong>{props.profile.rashi ?? "—"}</strong></span><span><small>NAKSHATRA</small><strong>{props.profile.nakshatra ?? "—"}{props.profile.nakshatra_pada ? ` · ${props.profile.nakshatra_pada}` : ""}</strong></span><span><small>LAGNA</small><strong>{props.profile.lagna?.sign ?? "—"}</strong></span><span><small>DASHA</small><strong>{props.profile.dasha?.mahadasha ?? "—"}</strong></span></div>
                <Link className="workspace-text-link" href="/kundli">Review birth details <ArrowUpRight size={14} /></Link>
              </> : <>
                <p className="workspace-muted">Calculate your birth chart once to unlock a personal Vedic reading.</p>
                <Link className="workspace-primary-link" href="/kundli">Set up my Kundli <ArrowUpRight size={15} /></Link>
              </>}
            </section>
          </aside>

          <section className="workspace-results" aria-live="polite">
            <div className="workspace-result-heading">
              <div><p className="workspace-step">{selected ? `${selected.symbol} · NSE STOCK OVERVIEW` : "YOUR STOCK READING"}</p><h2>{selected ? selected.company : "Choose a stock to begin"}</h2>{selected && <span className="workspace-company-sector">{selected.sector} · Market evidence and personal Vedic alignment</span>}</div>
              {props.quote && <div className="workspace-quote"><strong>{money.format(props.quote.price)}</strong><span className={props.quote.changePercent >= 0 ? "up" : "down"}>{props.quote.changePercent >= 0 ? "+" : ""}{props.quote.changePercent.toFixed(2)}% today</span><small>{props.quote.marketState ?? "Market quote"}{props.quote.asOf ? ` · ${new Date(props.quote.asOf).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}</small></div>}
            </div>

            {selected && <section className="workspace-insight-grid" aria-label="Stock insight summary">
              <article className="workspace-insight-card market"><span className="workspace-insight-icon"><Activity size={18} /></span><div><small>MARKET INTELLIGENCE</small><strong>{props.technical ? props.technical.signal.direction.replaceAll("_", " ") : props.pendingSources.technical ? "Updating…" : "Unavailable"}</strong><p>{props.technical?.signal.indicators.rsi_14 != null ? `RSI ${props.technical.signal.indicators.rsi_14.toFixed(1)} · ` : ""}{props.technical?.signal.timeframe ?? "Technical indicators"}</p></div><b>{props.technical ? `${Math.round(props.technical.signal.confidence * 100)}%` : "—"}</b></article>
              <article className="workspace-insight-card model"><span className="workspace-insight-icon"><Brain size={18} /></span><div><small>ML BASELINE</small><strong>{props.ml?.signal.direction.replaceAll("_", " ") ?? (props.pendingSources.ml ? "Updating…" : "Unavailable")}</strong><p>{props.ml?.signal.probability_up != null ? `${Math.round(props.ml.signal.probability_up * 100)}% model probability · ${props.ml.signal.horizon}` : props.ml?.signal.horizon ?? "Model evidence"}</p></div><b>{props.ml ? `${Math.round(props.ml.signal.confidence * 100)}%` : "—"}</b></article>
              <article className="workspace-insight-card astro"><span className="workspace-insight-icon"><Sparkles size={18} /></span><div><small>PERSONAL VEDIC ALIGNMENT</small><strong>{alignment ? `${alignment.favourability} · ${alignment.direction}` : props.profile ? (props.pendingSources.alignment ? "Calculating…" : "Unavailable") : "Kundli needed"}</strong><p>{props.profile ? `${props.profile.rashi ?? "Chart ready"} · ${props.profile.nakshatra ?? "Personal lens"}` : "Set up your chart to personalize"}</p></div><b>{alignment ? signed(alignment.score) : "—"}</b></article>
            </section>}

            {!selected && <div className="workspace-empty"><Search size={23} /><strong>Your analysis will appear here</strong><p>Select a stock from your watchlist or search the NSE catalogue.</p></div>}
            {selected && !props.profile && !props.profileLoading && <div className="workspace-prompt"><Sparkles size={20} /><div><strong>Your Vedic reading needs a calculated Kundli</strong><p>Set up your chart to compare your birth placements with this stock’s reference chart.</p><Link href="/kundli">Calculate my Kundli <ArrowUpRight size={14} /></Link></div></div>}
            {props.loading && <div className="workspace-loading"><LoaderCircle size={18} className="spin" /> Loading remaining evidence for {selected?.symbol}…</div>}
            {props.errors.length > 0 && !props.loading && <div className="workspace-error" role="status"><TriangleAlert size={18} /><span>Some sources were unavailable: {props.errors.join(" · ")}</span><button type="button" onClick={props.onRetry}>Retry analysis</button></div>}

            {selected && props.profile && <section className="workspace-vedic-card">
              <p className="workspace-step"><Sparkles size={14} /> PERSONAL VEDIC ALIGNMENT</p>
              {alignment ? <div className="workspace-reading-row"><div><h3>{alignment.favourability} · {alignment.direction}</h3><p>{props.profile.rashi} · {props.profile.nakshatra} · {props.profile.dasha?.mahadasha ?? "Dasha unavailable"}</p></div><strong className={alignment.direction}>{signed(alignment.score)}</strong></div> : <div className="workspace-reading-row"><div><h3>{props.pendingSources.alignment ? "Calculating your alignment…" : "Reading unavailable"}</h3><p>{props.errors.find((error) => error.startsWith("Kundli alignment:")) ?? (props.pendingSources.alignment ? "Using your saved chart and the stock’s reference profile." : "Retry the analysis or review your Kundli setup.")}</p></div><span>{props.pendingSources.alignment ? <LoaderCircle size={20} className="spin" /> : <TriangleAlert size={20} />}</span></div>}
              {alignment && <p className="workspace-reading-confidence">{Math.round(alignment.confidence * 100)}% heuristic confidence · {props.alignment?.stock_profile.reference_type} · {props.alignment?.stock_profile.reference_precision.replaceAll("_", " ")}</p>}
              <p className="workspace-belief-note"><ShieldCheck size={16} /> Belief-based interpretation, not a scientifically validated price prediction or investment advice.</p>
            </section>}

            {selected && <section className="workspace-final-intelligence" aria-label="Final stock intelligence">
              <div className="workspace-final-heading"><span className="workspace-final-icon"><Scale size={34} strokeWidth={1.4} /></span><div><p className="workspace-step"><Sparkles size={14} /> FINAL STOCK INTELLIGENCE · {selected.symbol}</p><h3>{finalLabel}</h3><p>{marketSummary}</p></div></div>
              <div className="workspace-intelligence-tags"><span>Market: {props.fusion?.quantitative.direction.replaceAll("_", " ") ?? (availableMarketDirections.length ? `provisional ${provisionalMarketDirection} · ${availableMarketDirections.length} sources` : props.pendingSources.fusion ? "updating" : "unavailable")}</span><span>Vedic: {alignment ? `${alignment.favourability.toLowerCase()} · belief-based` : "not available"}</span><span>Confidence is a heuristic, not odds of profit</span></div>
              <div className="workspace-intelligence-details">
                <div><h4>Why this summary?</h4>{whyItems.length ? whyItems.map((item) => <p key={item}><Check size={15} />{item}</p>) : <p><Info size={15} />{props.pendingSources.technical || props.pendingSources.ml || props.pendingSources.news ? "Waiting for market evidence." : "No market evidence is available."}</p>}</div>
                <div className="workspace-intelligence-risks"><h4><ShieldAlert size={16} /> Risks and limits</h4>{riskItems.map((item) => <p key={item}><TriangleAlert size={15} />{item}</p>)}</div>
              </div>
              <p className="workspace-final-disclaimer">This is a research summary, not a buy, hold, or sell instruction. Market signals and belief-based astrology are shown separately.</p>
            </section>}

            <section className="workspace-feature-grid" aria-label="Astrology insights and score explanation">
              <article className="workspace-astro-facts-card">
                <div className="workspace-orbit-visual" aria-hidden="true">
                  <span className="workspace-orbit-ring ring-one"><i /></span>
                  <span className="workspace-orbit-ring ring-two"><i /></span>
                  <span className="workspace-orbit-ring ring-three"><i /></span>
                  <span className="workspace-orbit-sun" />
                </div>
                <div className="workspace-astro-facts-content">
                  <p className="workspace-step"><Orbit size={14} /> ASTROLOGY INSIGHTS</p>
                  <h3>Your chart at a glance</h3>
                  {props.profile ? <>
                    <div className="workspace-astro-fact-grid">
                      <span><small>RASHI</small><strong>{props.profile.rashi ?? "—"}</strong></span>
                      <span><small>NAKSHATRA</small><strong>{props.profile.nakshatra ?? "—"}{props.profile.nakshatra_pada ? ` · Pada ${props.profile.nakshatra_pada}` : ""}</strong></span>
                      <span><small>LAGNA</small><strong>{props.profile.lagna?.sign ?? "—"}</strong></span>
                      <span><small>MAHADASHA</small><strong>{props.profile.dasha?.mahadasha ?? "—"}</strong></span>
                    </div>
                    {visiblePlanets.length > 0 && <div className="workspace-planet-list" aria-label="Selected planetary placements">{visiblePlanets.map(([name, placement]) => <span key={name}><b>{name}</b><small>{placement.sign} {placement.degree.toFixed(1)}°{placement.retrograde ? " · Rx" : ""}</small></span>)}</div>}
                    <Link href="/kundli" className="workspace-text-link">View full Kundli <ArrowUpRight size={14} /></Link>
                  </> : <>
                    <p className="workspace-muted">Calculate your Kundli to see your Rashi, Nakshatra, Lagna, and planetary placements here.</p>
                    <Link href="/kundli" className="workspace-primary-link">Set up my Kundli <ArrowUpRight size={14} /></Link>
                  </>}
                  <small className="workspace-visual-caption">Orbit artwork is illustrative · chart facts come from the Kundli engine</small>
                </div>
              </article>

              <div className="workspace-agent-card">
                <div className="workspace-agent-intro"><p className="workspace-step"><Brain size={14} /> ASTROSTOCKS AGENT</p><h3>What do these scores mean?</h3><p>Ask the research agent to explain the market, model, and Vedic signals, then compare your watchlist by personal Kundli alignment.</p></div>
                <p className="workspace-score-guide"><strong>Quick guide:</strong> Vedic and market consensus scores run from −1 to +1: positive is supportive, negative is conflicting, and near 0 is mixed. ML shows a model probability, not a price target. Confidence is a heuristic about the evidence, not odds of profit. The agent identifies the strongest Vedic match in your watchlist; it does not make an investment pick.</p>
                {agentSymbols.length > 0 ? <AgentPanel key={`dashboard-agent-v2-${selected?.symbol ?? "watchlist"}-${agentSymbols.join(",")}`} symbols={agentSymbols} historyKey="astro-dashboard-agent-chat-v2" initialPrompt={selected ? `Explain ${selected.symbol}'s scores and compare my watchlist by Kundli alignment. Name the strongest Vedic match; keep market evidence separate.` : "Explain the scores and compare my watchlist by Kundli alignment. Name the strongest Vedic match; keep market evidence separate."} /> : <p className="workspace-muted workspace-agent-empty">Add a supported NSE stock to your watchlist, then ask the agent to explain its scores and Vedic match.</p>}
              </div>
            </section>

            {selected && <div className="workspace-disclosures">
              <details>
                <summary><span><Sparkles size={16} /> Why this result?</span><span>Show factors</span></summary>
                {!alignment ? <p className="workspace-detail-empty">Calculate your Kundli and select a stock to see the Vedic factors behind the result.</p> : <div className="workspace-detail-body">
                  <div className="workspace-factor-columns"><div><h4>Supporting factors</h4>{alignment.supporting_factors.length ? alignment.supporting_factors.map((factor) => <p className="factor-support" key={factor}><b>+</b>{factor.replaceAll("_", " ")}</p>) : <p>No supporting factors returned.</p>}</div><div><h4>Conflicting factors</h4>{alignment.conflicting_factors.length ? alignment.conflicting_factors.map((factor) => <p className="factor-conflict" key={factor}><b>−</b>{factor.replaceAll("_", " ")}</p>) : <p>No conflicting factors returned.</p>}</div></div>
                  <div className="workspace-component-grid">{Object.entries(alignment.components).map(([key, value]) => <div key={key}><span>{key.replaceAll("_", " ")}</span><strong>{alignment.component_availability[key as keyof typeof alignment.component_availability] ? signed(value) : "Unavailable"}</strong><small>Weight {alignment.weights[key as keyof typeof alignment.weights].toFixed(2)}</small></div>)}</div>
                  {alignment.limitations.map((limitation) => <p className="workspace-limitation" key={limitation}><Info size={14} />{limitation}</p>)}
                  <p className="workspace-method">{alignment.method} · Ruleset {alignment.ruleset_version} · Ephemeris {props.alignment?.provenance.ephemeris_version}</p>
                </div>}
              </details>

              <details>
                <summary><span><Info size={16} /> Market evidence</span><span>{[props.technical, props.ml, props.news, props.fusion].filter(Boolean).length} sources</span></summary>
                <div className="workspace-evidence-grid">
                  <EvidenceCard title="Technical indicators" direction={props.technical?.signal.direction.replaceAll("_", " ")} value={signed(props.technical?.signal.score)} confidence={props.technical?.signal.confidence} items={props.technical?.signal.evidence ?? []} empty={props.pendingSources.technical ? "Loading technical indicators…" : "Technical evidence unavailable."} />
                  <EvidenceCard title="ML baseline" direction={props.ml?.signal.direction.replaceAll("_", " ")} value={props.ml?.signal.probability_up === null || props.ml?.signal.probability_up === undefined ? "—" : `${Math.round(props.ml.signal.probability_up * 100)}% up probability`} confidence={props.ml?.signal.confidence} items={props.ml?.signal.evidence ?? []} empty={props.pendingSources.ml ? "Loading model result…" : "Model evidence unavailable."} />
                  <EvidenceCard title="News sentiment" direction={props.news?.signal.label.replaceAll("_", " ")} value={signed(props.news?.signal.score)} confidence={props.news?.signal.confidence} items={props.news?.signal.evidence ?? []} empty={props.pendingSources.news ? "Loading news…" : "No usable news evidence returned."} />
                  <EvidenceCard title="Quantitative consensus" direction={props.fusion?.quantitative.direction.replaceAll("_", " ")} value={signed(props.fusion?.quantitative.score)} confidence={props.fusion?.quantitative.confidence} items={props.fusion?.quantitative.contributions.filter((item) => item.available).map((item) => `${item.label}: ${signed(item.score)} · ${Math.round(item.confidence * 100)}% confidence`) ?? []} empty={props.pendingSources.fusion ? "Calculating consensus…" : "Consensus unavailable."} />
                </div>
                <p className="workspace-source-note">Market data: Yahoo Finance · News: Google News RSS · Last quote: {props.quote?.asOf ? new Date(props.quote.asOf).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—"}. Model output is a direction classifier, not a price target.</p>
              </details>
            </div>}
          </section>
        </div>
      </main>
    </div>
  );
}

function EvidenceCard({ title, direction, value, confidence, items, empty }: { title: string; direction?: string; value: string; confidence?: number; items: string[]; empty: string }) {
  return <section className="workspace-evidence-card"><div><span>{title}</span><strong>{direction ? `${direction} · ${value}` : value}</strong>{typeof confidence === "number" && <small>{Math.round(confidence * 100)}% heuristic confidence</small>}</div>{items.length ? <ul>{items.slice(0, 4).map((item) => <li key={item}>{item}</li>)}</ul> : <p>{empty}</p>}</section>;
}
