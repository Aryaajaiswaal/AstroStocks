import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleHelp, LoaderCircle, Orbit, Search, Send, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { Link } from "wouter";
import { MARKET_SYMBOLS, type MarketQuote } from "@shared/market";
import type { PersonalAlignmentResponse } from "@shared/astro";
import type { TechnicalResponse } from "@shared/technical";
import type { MLResponse } from "@shared/ml";
import type { NewsSentimentResponse } from "@shared/news";
import type { FusionResponse } from "@shared/fusion";

type AstroFacts = {
  rashi?: string;
  nakshatra?: string;
  nakshatra_pada?: number;
  lagna?: { sign?: string; degree?: number } | null;
  dasha?: { mahadasha?: string; antardasha?: string };
  numerology?: { life_path?: number };
  life_path?: number;
  planetary_positions?: Record<string, { sign: string; degree: number; retrograde: boolean }>;
  provenance?: { ephemeris_version?: string; ruleset_version?: string; calculation_timestamp?: string; location_source?: string };
};

type AgentResult = {
  status: "complete" | "degraded";
  reason?: string;
  detail?: string;
  engineResultsAvailable: boolean;
  answer?: {
    headline: string;
    summary: string;
    answer: string;
    stance: string;
    confidence: number;
    watchlist: Array<{ symbol: string; signal: string; reason: string }>;
    nextSteps: string[];
    caveats: string[];
    what_matters: Array<{ text: string; evidence_refs: string[] }>;
    risks: Array<{ text: string; evidence_refs: string[] }>;
    research_suggestions: Array<{ text: string; evidence_refs: string[] }>;
    overall_outlook: string;
  };
  plan?: { task: string; horizon: string; symbols: string[]; useKundli: boolean };
  structuredResearch?: Array<{ symbol: string; fusion: FusionResponse | null; lensSummary: AgentLens[]; availableEvidence: string[] }>;
  lensSummary?: AgentLens[];
  consensus?: Array<{ symbol: string; consensus: FusionResponse["consensus"] | null }>;
  toolTrace?: Array<{ tool: string; status: string; detail: string }>;
  generatedAt?: string;
  providerStatus?: number;
};

type AgentLens = { symbol: string; lens: string; direction: string | null; score: number | null; confidence: number | null };
type BriefTurn = { id: string; role: "user" | "assistant"; text: string; result?: AgentResult };
interface ObservatoryOverlayProps {
  selectedStock: string | null;
  onSelectStock: (symbol: string | null) => void;
  activeSection: number;
  profile: AstroFacts | null;
  profileLoading: boolean;
  isDemoProfile: boolean;
  quote: MarketQuote | null;
  watchlistQuotes: MarketQuote[];
  alignment: PersonalAlignmentResponse | null;
  technical: TechnicalResponse | null;
  ml: MLResponse | null;
  news: NewsSentimentResponse | null;
  fusion: FusionResponse | null;
  loading: boolean;
  errors: string[];
  agentProfile: Record<string, string>;
  onAgentStageChange: (stage: number | null) => void;
}

const sectionNames = ["Observatory", "Your sky", "Choose a stock", "In orbit", "Alignment", "Evidence", "Why?", "Archive"];
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const signedScore = (score: number | null | undefined) => typeof score === "number" ? `${score > 0 ? "+" : ""}${score.toFixed(2)}` : "—";
const researchStages = ["UNDERSTANDING REQUEST", "MARKET DATA", "TECHNICAL", "QUANTITATIVE MODEL", "NEWS", "ASTROLOGY", "NUMEROLOGY", "PERSONAL ALIGNMENT", "CRITIC", "SYNTHESIS"];

function ScrollLink({ index, label }: { index: number; label: string }) {
  return <a className="obs-text-link" href={`#obs-${index}`}><span>{label}</span><ArrowRight size={14} /></a>;
}

function ObservatoryHeader({ activeSection }: { activeSection: number }) {
  return (
    <header className="obs-header">
      <a className="obs-brand" href="#obs-0" aria-label="AstroStocks observatory home">
        <span className="obs-brand-mark"><Orbit size={21} strokeWidth={1.4} /></span>
        <span>ASTRO<span>STOCKS</span><small>RESEARCH OBSERVATORY</small></span>
      </a>
      <nav className="obs-nav" aria-label="Observatory sections">
        {sectionNames.map((name, index) => (
          <a key={name} className={activeSection === index ? "is-current" : ""} href={`#obs-${index}`} aria-label={`${String(index + 1).padStart(2, "0")} ${name}`}>
            <span>{String(index + 1).padStart(2, "0")}</span>{name}
          </a>
        ))}
      </nav>
      <Link className="obs-compare-link" href="/markets">MARKET RESEARCH</Link>
      <Link className="obs-profile-link" href="/kundli"><UserRound size={15} /><span>MY KUNDLI</span><ArrowUpRight size={13} /></Link>
    </header>
  );
}

function StockSearch({ selectedStock, onSelectStock }: Pick<ObservatoryOverlayProps, "selectedStock" | "onSelectStock">) {
  const id = useId().replaceAll(":", "");
  const inputId = `observatory-stock-search-${id}`;
  const resultsId = `observatory-stock-results-${id}`;
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return MARKET_SYMBOLS.filter((stock) => !query || `${stock.symbol} ${stock.company} ${stock.sector}`.toLowerCase().includes(query)).slice(0, 6);
  }, [search]);
  const selected = MARKET_SYMBOLS.find((item) => item.symbol === selectedStock);

  return (
    <div className="stock-search-wrap">
      <label className="stock-search-label" htmlFor={inputId}>SEARCH STOCK <span>· NSE CATALOG</span></label>
      <div className={`stock-search${open ? " is-open" : ""}`}>
        <Search size={17} />
        <input
          id={inputId}
          value={search}
          onFocus={() => setOpen(true)}
          onChange={(event) => { setSearch(event.target.value); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter" && matches[0]) {
              onSelectStock(matches[0].symbol);
              setSearch(matches[0].symbol);
              setOpen(false);
            }
          }}
          placeholder={selectedStock ?? "Ticker or company name"}
          autoComplete="off"
          aria-expanded={open}
          aria-controls={resultsId}
        />
        <button className="stock-search-action" type="button" onClick={() => selectedStock ? onSelectStock(null) : setOpen((value) => !value)} aria-label={selectedStock ? "Clear selected stock" : "Show stock catalog"}>
          {selectedStock ? <span>RESET</span> : <ChevronDown size={15} />}
        </button>
        {open && (
          <div id={resultsId} className="stock-search-results" role="listbox" aria-label="Supported NSE stocks">
            {matches.map((item) => (
              <button
                type="button"
                role="option"
                aria-selected={item.symbol === selectedStock}
                key={item.symbol}
                onClick={() => { onSelectStock(item.symbol); setSearch(item.symbol); setOpen(false); }}
              >
                <span className="stock-result-name"><strong>{item.company}</strong><small>{item.symbol} · NSE · {item.sector}</small></span>
                <span className="stock-result-select">{item.symbol === selectedStock ? <Check size={15} /> : "SELECT →"}</span>
              </button>
            ))}
            {!matches.length && <p className="stock-no-results">No supported stocks match that search.</p>}
          </div>
        )}
      </div>
      <p className="stock-picker-footnote">{selected ? <>CURRENT OBJECT <strong>{selected.symbol}</strong> · {selected.company}</> : "A new object will appear when you choose a listed company."}</p>
    </div>
  );
}

function AstroFacts({ profile, profileLoading, isDemoProfile }: Pick<ObservatoryOverlayProps, "profile" | "profileLoading" | "isDemoProfile">) {
  const facts = [
    ["RASHI", profile?.rashi],
    ["NAKSHATRA", profile?.nakshatra],
    ["PADA", profile?.nakshatra_pada],
    ["LAGNA", profile?.lagna?.sign],
    ["DASHA", profile?.dasha?.mahadasha ? `${profile.dasha.mahadasha}${profile.dasha.antardasha ? ` / ${profile.dasha.antardasha}` : ""}` : undefined],
    ["LIFE PATH", profile?.numerology?.life_path ?? profile?.life_path],
  ] as const;
  const planetaryNames = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Rahu", "Ketu"];
  return (
    <div className="sky-facts">
      <div className="sky-facts-header">
        <span>YOUR SKY</span>
        <span className={`sky-source${isDemoProfile ? " demo" : ""}`}>{profileLoading ? "CALCULATING" : !profile ? "NOT SET UP" : isDemoProfile ? "NOT CALCULATED" : "ENGINE CALCULATED"}</span>
      </div>
      {facts.map(([label, value]) => (
        <div className="sky-fact" key={label}><span>{label}</span><strong>{value ?? (profileLoading ? "…" : "—")}</strong></div>
      ))}
      {profile?.planetary_positions && (
        <div className="sky-placements">
          <span>PLANETARY PLACEMENTS · ENGINE CALCULATED</span>
          <div>{planetaryNames.map((name) => {
            const placement = profile.planetary_positions?.[name];
            return placement ? <span key={name}><small>{name}</small><strong>{placement.sign} {placement.degree.toFixed(1)}°{placement.retrograde ? " Rx" : ""}</strong></span> : null;
          })}</div>
        </div>
      )}
      {profile?.provenance && <p className="sky-engine-meta">EPHEMERIS {profile.provenance.ephemeris_version ?? "—"} · RULESET {profile.provenance.ruleset_version ?? "—"}</p>}
      {!profile && !profileLoading && <p className="sky-unavailable">Calculate your Kundli to activate personal Vedic stock alignment. <Link href="/kundli">Set up your chart →</Link></p>}
    </div>
  );
}

function ResearchSignal({ label, score, detail, tone }: { label: string; score: number | null | undefined; detail: string; tone?: string }) {
  return (
    <div className={`research-signal${tone ? ` ${tone}` : ""}`}>
      <span className="research-signal-label">{label}</span>
      <strong>{signedScore(score)}</strong>
      <small>{detail}</small>
    </div>
  );
}

function ResearchBrief({ props }: { props: ObservatoryOverlayProps }) {
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const [messages, setMessages] = useState<BriefTurn[]>([]);
  const [error, setError] = useState("");
  const requestController = useRef<AbortController | null>(null);
  const stageTimer = useRef<number | null>(null);

  useEffect(() => {
    requestController.current?.abort();
    if (stageTimer.current !== null) window.clearInterval(stageTimer.current);
    requestController.current = null;
    stageTimer.current = null;
    setMessages([]);
    setPrompt("");
    setError("");
    setRunning(false);
    setStageIndex(0);
    props.onAgentStageChange(null);
    return () => {
      requestController.current?.abort();
      if (stageTimer.current !== null) window.clearInterval(stageTimer.current);
      requestController.current = null;
      stageTimer.current = null;
    };
  }, [props.selectedStock]);

  async function runResearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!props.selectedStock || prompt.trim().length < 3 || running) return;
    const currentPrompt = prompt.trim();
    const controller = new AbortController();
    requestController.current = controller;
    setRunning(true);
    setError("");
    setStageIndex(0);
    let currentStage = 0;
    const interval = window.setInterval(() => {
      currentStage = Math.min(currentStage + 1, researchStages.length - 1);
      setStageIndex(currentStage);
      props.onAgentStageChange(currentStage);
    }, 1800);
    stageTimer.current = interval;
    try {
      const response = await fetch("/api/agent/research", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          prompt: currentPrompt,
          symbols: [props.selectedStock],
          profile: props.agentProfile,
          conversation: messages.slice(-16).map(({ role, text }) => ({ role, content: text })),
        }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const payload = await response.json() as AgentResult & { error?: string };
      if (payload.status === "degraded") {
        const reply = payload.engineResultsAvailable
          ? "AI synthesis is unavailable, but deterministic backend research completed. Review the returned lenses and evidence before drawing conclusions."
          : "The research run did not return usable backend evidence.";
        const now = Date.now();
        setMessages((current): BriefTurn[] => [
          ...current,
          { id: `${now}-user`, role: "user" as const, text: currentPrompt },
          { id: `${now}-assistant`, role: "assistant" as const, text: reply, result: payload },
        ].slice(-16));
        setPrompt("");
        return;
      }
      const answer = payload.answer;
      if (!response.ok || payload.status !== "complete" || !answer) {
        throw new Error(payload.error ?? "The research brief could not be generated.");
      }
      const now = Date.now();
      setMessages((current): BriefTurn[] => [
        ...current,
        { id: `${now}-user`, role: "user" as const, text: currentPrompt },
        { id: `${now}-assistant`, role: "assistant" as const, text: answer.summary, result: payload },
      ].slice(-16));
      setPrompt("");
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The research brief could not be generated.");
    } finally {
      window.clearInterval(interval);
      if (stageTimer.current === interval) stageTimer.current = null;
      if (requestController.current === controller) {
        requestController.current = null;
        props.onAgentStageChange(null);
        setRunning(false);
      }
    }
  }

  return (
    <div className="research-brief">
      <div className="brief-intro">
        <span><Sparkles size={12} /> ASTROSTOCKS AGENT · EVIDENCE-LED SYNTHESIS</span>
        <h3>Research brief</h3>
        <p>Ask a question, then follow up in the same evidence-led conversation. Backend evidence remains authoritative; this is analysis, not an instruction to trade.</p>
      </div>
      <form className="brief-form" onSubmit={runResearch}>
        <input value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={props.selectedStock ? `Ask about ${props.selectedStock} evidence…` : "Choose a stock before requesting a brief"} aria-label="Ask AstroStocks for a research brief" disabled={!props.selectedStock || running} />
        <button type="submit" disabled={!props.selectedStock || prompt.trim().length < 3 || running} aria-label="Generate research brief">
          {running ? <LoaderCircle size={16} className="spin" /> : <Send size={15} />}
          <span>{running ? "RESEARCHING" : "ASK"}</span>
        </button>
      </form>
      {!props.selectedStock && <p className="brief-empty">Select a supported NSE stock to run a server-side research synthesis.</p>}
      {running && (
        <div className="brief-progress" aria-live="polite">
          {researchStages.map((stage, index) => <span key={stage} className={index < stageIndex ? "done" : index === stageIndex ? "current" : ""}>{index < stageIndex ? "✓" : String(index + 1).padStart(2, "0")} {stage}</span>)}
        </div>
      )}
      {error && <p className="brief-error" role="alert">{error}</p>}
      <div className="brief-thread" aria-live="polite">
        {messages.map((message) => {
          if (message.role === "user") return <p className="brief-user-turn" key={message.id}>{message.text}</p>;
          const result = message.result;
          const answer = result?.answer;
          return (
            <div className="brief-run" key={message.id}>
              {result?.status === "degraded" && (
                <div className="brief-degraded" role="status">
                  <div>
                    <span>AI BRIEF UNAVAILABLE{result.providerStatus ? ` · HTTP ${result.providerStatus}` : ""}</span>
                    <strong>{result.detail ?? "The AI provider did not return a research brief."}</strong>
                    <p>{result.engineResultsAvailable ? message.text : "No verified backend research results were returned for this request."}</p>
                  </div>
                  <div className="brief-degraded-lenses">
                    {(result.lensSummary ?? []).filter((lens) => lens.symbol === props.selectedStock).map((lens) => (
                      <div key={`${lens.symbol}-${lens.lens}`}>
                        <span>{lens.lens.replaceAll("_", " ").toUpperCase()}</span>
                        <strong>{signedScore(lens.score)}</strong>
                        <small>{lens.direction?.replaceAll("_", " ").toUpperCase() ?? "NO SIGNAL"}</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {result?.status === "complete" && answer && (
                <div className="brief-result">
                  <div className="brief-result-head">
                    <span>RESEARCH BRIEF · {result.plan?.symbols.join(" / ")}</span>
                    <small>{result.generatedAt ? new Date(result.generatedAt).toLocaleString("en-IN") : "—"} · {Math.round(answer.confidence * 100)}% ENGINE CONFIDENCE</small>
                  </div>
                  <h4>{answer.headline}</h4>
                  <p className="brief-summary">{answer.summary}</p>
                  <div className="brief-result-lenses">
                    {(result.lensSummary ?? []).filter((lens) => lens.symbol === props.selectedStock).map((lens) => (
                      <div key={`${lens.symbol}-${lens.lens}`}>
                        <span>{lens.lens.replaceAll("_", " ").toUpperCase()}</span>
                        <strong>{signedScore(lens.score)}</strong>
                        <small>{lens.direction?.replaceAll("_", " ").toUpperCase() ?? "NO SIGNAL"} · {typeof lens.confidence === "number" ? `${Math.round(lens.confidence * 100)}% ENGINE CONFIDENCE` : "CONFIDENCE UNAVAILABLE"}</small>
                      </div>
                    ))}
                  </div>
                  <div className="brief-result-columns">
                    <div><h5>WHAT MATTERS</h5>{answer.what_matters.length ? answer.what_matters.map((item, index) => <p key={`${index}-${item.text}`}><i>+</i>{item.text}</p>) : <p><i>·</i>No cited supporting insight returned.</p>}</div>
                    <div><h5>WHAT COULD CHANGE THIS VIEW</h5>{answer.risks.length ? answer.risks.map((item, index) => <p key={`${index}-${item.text}`}><i>−</i>{item.text}</p>) : <p><i>·</i>No cited risk returned.</p>}</div>
                  </div>
                  {answer.research_suggestions.length > 0 && <div className="brief-suggestions"><h5>RESEARCH SUGGESTIONS</h5>{answer.research_suggestions.map((item, index) => <p key={`${index}-${item.text}`}><i>→</i>{item.text}</p>)}</div>}
                  <div className="brief-trace">{(result.toolTrace ?? []).map((item) => <span key={item.tool} title={item.detail} className={item.status}>{item.tool.replaceAll("_", " ")} · {item.status}</span>)}</div>
                  {answer.caveats.length > 0 && <p className="brief-caveat">{answer.caveats.slice(0, 2).join(" · ")}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ObservatoryOverlay(props: ObservatoryOverlayProps) {
  const [whyOpen, setWhyOpen] = useState(false);
  const stock = MARKET_SYMBOLS.find((item) => item.symbol === props.selectedStock);
  const personalScore = props.alignment?.personal_alignment.score;
  const alignment = props.alignment?.personal_alignment;
  const fusion = props.fusion;
  const archiveCount = props.quote?.candles.length;
  const dataTimestamp = fusion?.provenance.dataTimestamp ?? props.alignment?.provenance.data_timestamp ?? props.quote?.asOf;
  const lensConsensus = fusion?.consensus;

  return (
    <div className="observatory-overlay">
      <ObservatoryHeader activeSection={props.activeSection} />
      <main>
        <section className="obs-section obs-hero" id="obs-0">
          <div className="obs-section-index"><span>01</span><i /> THE OBSERVATORY</div>
          <div className="hero-copy">
            <p className="obs-kicker"><span /> INDIAN EQUITIES · CELESTIAL RESEARCH</p>
            <h1>THE MARKET,<br />SEEN THROUGH<br /><em>YOUR SKY.</em></h1>
            <p className="hero-summary">A personal financial observatory. Live market evidence, planetary context, and your own point of reference — held in one field of view.</p>
            <ScrollLink index={2} label="CHOOSE A STOCK TO ANALYZE" />
            <div className="home-watchlist"><div className="home-watchlist-heading"><span>YOUR WATCHLIST · LIVE SNAPSHOT</span><Link href="/watchlist">EDIT WATCHLIST <ArrowUpRight size={12} /></Link></div>
              {props.watchlistQuotes.length ? <div className="home-watchlist-grid">{props.watchlistQuotes.map((quote) => <button type="button" key={quote.symbol} onClick={() => { props.onSelectStock(quote.symbol); document.getElementById("obs-3")?.scrollIntoView({ behavior: "smooth" }); }}><span><strong>{quote.symbol}</strong><small>{quote.company}</small></span><b>{money.format(quote.price)}</b><i className={quote.changePercent >= 0 ? "up" : "down"}>{quote.changePercent >= 0 ? "+" : ""}{quote.changePercent.toFixed(2)}%</i></button>)}</div> : <p className="home-watchlist-empty">No watchlist quotes yet. <Link href="/watchlist">Add an NSE stock</Link></p>}
            </div>
          </div>
          <div className="hero-coordinate"><span>15° 17′ 52″ N</span><span>73° 49′ 05″ E</span><i>SIDEREAL REFERENCE · 01</i></div>
          <a className="obs-scroll-cue" href="#obs-1"><ArrowDown size={14} /> SCROLL TO BEGIN</a>
        </section>

        <section className="obs-section obs-sky-section" id="obs-1">
          <div className="obs-section-index"><span>02</span><i /> YOUR SKY</div>
          <div className="obs-sky-copy">
            <p className="obs-kicker">THE OBSERVER IS THE REFERENCE POINT</p>
            <h2>Your birth chart,<br />as <em>coordinates.</em></h2>
            <p className="obs-body">A calculated profile anchors the personal lens. The sky is rendered from the deterministic research engine — never inferred in the browser.</p>
            <Link className="obs-inline-link" href="/profile"><UserRound size={14} /> REVIEW BIRTH DETAILS <ArrowUpRight size={13} /></Link>
          </div>
          <AstroFacts profile={props.profile} profileLoading={props.profileLoading} isDemoProfile={props.isDemoProfile} />
          <span className="orbit-annotation">SIDEREAL · LAHIRI AYANAMSHA<br />ENGINE-DERIVED PLACEMENTS</span>
        </section>

        <section className="obs-section obs-select-section" id="obs-2">
          <div className="obs-section-index"><span>03</span><i /> CHOOSE YOUR STOCK</div>
          <div className="obs-select-copy">
            <p className="obs-kicker">THE NEXT BODY IS YOURS TO CHOOSE</p>
            <h2>What enters<br />your <em>universe?</em></h2>
            <p className="obs-body">Search the supported NSE catalog. Your selection becomes the subject of a fresh market and personal-alignment analysis.</p>
          </div>
          <StockSearch selectedStock={props.selectedStock} onSelectStock={props.onSelectStock} />
          <div className="selection-annotation"><span>08</span><i /> SUPPORTED NSE OBJECTS<br />LIVE QUOTE · TECHNICAL · NEWS · PERSONAL ASTRO</div>
        </section>

        <section className="obs-section obs-orbit-section" id="obs-3">
          <div className="obs-section-index"><span>04</span><i /> THE STOCK ENTERS YOUR ORBIT</div>
          <div className="orbital-copy">
            <p className="obs-kicker">{props.selectedStock ? "OBJECT ACQUIRED · LIVE DATA REQUESTED" : "AN OPEN ORBIT"}</p>
            <h2>{props.selectedStock ? <>{props.selectedStock}<br /><em>in your orbit.</em></> : <>A place for<br /><em>your selection.</em></>}</h2>
            <p className="obs-body">{props.selectedStock ? stock?.company : "Choose any supported NSE stock to set the object in motion."}{props.quote ? ` · ${money.format(props.quote.price)} · ${props.quote.marketState}` : ""}</p>
            {props.loading && <p className="obs-live-status"><span className="obs-pulse" /> LOADING BACKEND ANALYSIS</p>}
            {props.errors.length > 0 && <p className="obs-error">{props.errors[0]}</p>}
            <StockSearch selectedStock={props.selectedStock} onSelectStock={props.onSelectStock} />
          </div>
          <span className="orbit-coordinate">OBJECT TRACKING<br />{props.selectedStock ?? "AWAITING SELECTION"}<br />{props.quote?.asOf ? new Date(props.quote.asOf).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "NO MARKET TIMESTAMP"}</span>
        </section>

        <section className="obs-section obs-alignment-section" id="obs-4">
          <div className="obs-section-index"><span>05</span><i /> THE ALIGNMENT</div>
          <div className="alignment-copy">
            <p className="obs-kicker">USER PROFILE + STOCK PROFILE + TRANSITS + NUMEROLOGY</p>
            <h2>Two profiles.<br /><em>One inquiry.</em></h2>
            <p className="obs-body">Calculated from your profile and the selected stock, separately from empirical market research.</p>
            <div className="alignment-result">
              <span>PERSONAL ASTRO ALIGNMENT</span>
              {alignment ? <strong className={alignment.direction}>{signedScore(personalScore)}</strong> : <strong className="unavailable">{props.loading ? "…" : "—"}</strong>}
              <small>{alignment ? `${alignment.favourability} · ${alignment.direction.toUpperCase()}` : props.selectedStock ? "AWAITING BACKEND RESULT" : "SELECT A STOCK TO CALCULATE"}</small>
            </div>
            <div className="alignment-lens-count" aria-live="polite">
              <span>YOUR SKY × {props.selectedStock ?? "SELECTED STOCK"}</span>
              <strong>{lensConsensus ? `${lensConsensus.favourable} / ${lensConsensus.available}` : "— / —"}</strong>
              <small>AVAILABLE LENSES FAVOURABLE</small>
            </div>
          </div>
          <div className="alignment-equation"><span>YOUR SKY</span><i>×</i><span>STOCK PROFILE</span><i>→</i><span>PERSONAL OVERLAY</span></div>
          {alignment && <p className="alignment-provenance">RULESET {props.alignment?.provenance.ruleset_version} · {alignment.method} · {alignment.confidence.toFixed(2)} CONFIDENCE</p>}
          <p className="belief-note"><ShieldCheck size={14} /> Belief-based simulation. Not a scientifically validated market predictor or investment advice.</p>
        </section>

        <section className="obs-section obs-evidence-section" id="obs-5">
          <div className="obs-section-index"><span>06</span><i /> THE EVIDENCE</div>
          <div className="evidence-heading">
            <div><p className="obs-kicker">INDEPENDENT LENSES · SOURCE-ATTRIBUTED</p><h2>Evidence,<br /><em>not certainty.</em></h2></div>
            <p className="obs-body">Market, technical, model, news, and personal context remain distinct. Missing inputs stay missing.</p>
          </div>
          <div className="research-signals">
            <ResearchSignal label="QUANTITATIVE" score={fusion?.quantitative.score} detail={fusion?.quantitative.direction.replaceAll("_", " ").toUpperCase() ?? "NO SIGNAL"} tone="quantitative" />
            <ResearchSignal label="TECHNICAL" score={props.technical?.signal.score} detail={props.technical?.signal.direction.replaceAll("_", " ").toUpperCase() ?? "NO SIGNAL"} />
            <ResearchSignal label="NEWS" score={props.news?.signal.score} detail={props.news?.signal.label.replaceAll("_", " ").toUpperCase() ?? "NO SIGNAL"} tone="news" />
            <ResearchSignal label="PERSONAL ASTRO" score={fusion?.personalizedOverlay.score} detail={fusion?.personalizedOverlay.direction.toUpperCase() ?? "NO SIGNAL"} tone="personal" />
          </div>
          <div className="evidence-bottom">
            <div className="lens-count">{fusion?.consensus ? <><strong>{fusion.consensus.favourable} / {fusion.consensus.available}</strong><span>LENSES FAVOURABLE · {fusion.consensus.summary}</span></> : <><strong>— / —</strong><span>CONSENSUS UNAVAILABLE</span></>}</div>
            <p>MODEL {props.ml?.signal.model ?? "—"} · TECHNICAL {props.technical?.signal.calculation_version ?? "—"} · NEWS {props.news?.signal.calculationVersion ?? "—"}</p>
          </div>
          <button className="why-button" type="button" onClick={() => { setWhyOpen(true); document.getElementById("obs-6")?.scrollIntoView({ behavior: "smooth" }); }}>
            <CircleHelp size={15} /> WHY THESE SIGNALS? <ArrowRight size={14} />
          </button>
          <ResearchBrief props={props} />
        </section>

        <section className={`obs-section obs-why-section${whyOpen ? " why-is-open" : ""}`} id="obs-6">
          <div className="obs-section-index"><span>07</span><i /> WHY?</div>
          <div className="why-copy">
            <p className="obs-kicker">SHOW THE WORK · KEEP THE LIMITS</p>
            <h2>Every signal<br />has a <em>source.</em></h2>
            <p className="obs-body">Review the engine's factors, ruleset metadata, and calculation evidence.</p>
            <button className="why-toggle" type="button" onClick={() => setWhyOpen((current) => !current)}>{whyOpen ? "CLOSE EXPLANATION" : "OPEN EXPLANATION"} <ChevronDown size={14} /></button>
          </div>
          <div className="why-details" aria-live="polite">
            <div className="factor-list">
              <h3>PERSONAL ASTRO · SUPPORTING</h3>
              {alignment?.supporting_factors.length ? alignment.supporting_factors.map((factor) => <p key={factor}><span className="factor-mark positive">+</span>{factor}</p>) : <p className="factor-empty">No supporting factor returned.</p>}
              <h3>PERSONAL ASTRO · CONFLICTING</h3>
              {alignment?.conflicting_factors.length ? alignment.conflicting_factors.map((factor) => <p key={factor}><span className="factor-mark negative">−</span>{factor}</p>) : <p className="factor-empty">No conflicting factor returned.</p>}
              <h3>QUANTITATIVE EVIDENCE</h3>
              {props.technical?.signal.evidence.slice(0, 3).map((factor) => <p key={factor}><span className="factor-mark neutral">·</span>{factor}</p>)}
              {props.news?.signal.evidence.slice(0, 2).map((factor) => <p key={factor}><span className="factor-mark neutral">·</span>{factor}</p>)}
            </div>
            <div className="metadata-list">
              <h3>CALCULATION METADATA</h3>
              <div><span>ASTRO RULESET</span><strong>{alignment?.ruleset_version ?? "—"}</strong></div>
              <div><span>ASTRO CALCULATION</span><strong>{props.alignment?.provenance.calculation_version ?? "—"}</strong></div>
              <div><span>EPHEMERIS</span><strong>{props.profile?.provenance?.ephemeris_version ?? props.alignment?.provenance.ephemeris_version ?? "—"}</strong></div>
              <div><span>TECHNICAL MODEL</span><strong>{props.technical?.signal.calculation_version ?? "—"}</strong></div>
              <div><span>ML MODEL</span><strong>{props.ml?.signal.model ?? "—"}</strong></div>
              <div><span>DATA TIMESTAMP</span><strong>{dataTimestamp ? new Date(dataTimestamp).toLocaleString("en-IN") : "—"}</strong></div>
              <div><span>ASTRO CONFIDENCE</span><strong>{alignment ? alignment.confidence.toFixed(2) : "—"}</strong></div>
              {alignment && Object.entries(alignment.components).map(([key, value]) => (
                <div key={key}><span>{key.replaceAll("_", " ").toUpperCase()} · WEIGHT {alignment.weights[key as keyof typeof alignment.weights].toFixed(2)}</span><strong>{alignment.component_availability[key as keyof typeof alignment.component_availability] ? value.toFixed(3) : "UNAVAILABLE"}</strong></div>
              ))}
              {alignment?.limitations.map((limitation) => <p key={limitation}>{limitation}</p>)}
            </div>
          </div>
        </section>

        <section className="obs-section obs-archive-section" id="obs-7">
          <div className="obs-section-index"><span>08</span><i /> THE ARCHIVE</div>
          <div className="archive-copy">
            <p className="obs-kicker">OBSERVATIONS, NOT PROMISES</p>
            <h2>A record of<br /><em>what we know.</em></h2>
            <p className="obs-body">{props.selectedStock ? `${props.selectedStock} research snapshot, with raw history retained for quantitative analysis.` : "Select a stock to open a source-attributed research record."}</p>
            <ScrollLink index={2} label="SELECT ANOTHER OBJECT" />
          </div>
          <div className="archive-record">
            <div className="archive-record-head"><Sparkles size={15} /><span>RESEARCH RECORD</span><span>{props.selectedStock ?? "EMPTY"}</span></div>
            <div><span>MARKET SERIES</span><strong>{archiveCount ? `${archiveCount} OBSERVATIONS` : "—"}</strong></div>
            <div><span>QUOTE AS OF</span><strong>{props.quote?.asOf ? new Date(props.quote.asOf).toLocaleString("en-IN") : "—"}</strong></div>
            <div><span>NEWS SOURCES</span><strong>{props.news?.signal.itemCount ?? "—"}</strong></div>
            <div><span>WALK-FORWARD VALIDATION</span><strong>{props.ml?.signal.validation_points ?? "—"} POINTS</strong></div>
            <div><span>MODEL LIMITATION</span><strong>{props.ml?.signal.limitations[0] ?? "NO FORECAST STORED"}</strong></div>
            <p>Historical information can be incomplete or delayed. This record is not a price target or a trading instruction.</p>
          </div>
          <footer className="obs-footer"><span>ASTROSTOCKS · FINANCIAL OBSERVATORY</span><span>LIVE MARKET DATA · BELIEF-BASED PERSONAL LENS</span><a href="#obs-0">BACK TO THE SKY ↑</a></footer>
        </section>
      </main>
      <div className="obs-global-status"><span className="obs-pulse" /> CELESTIAL FIELD · {props.activeSection < 3 ? "AWAITING STOCK SELECTION" : props.selectedStock ?? "AWAITING STOCK SELECTION"}</div>
    </div>
  );
}
