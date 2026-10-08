import { useEffect, useRef } from "react";
import type { MarketQuote } from "@shared/market";
import type { PersonalAlignmentResponse } from "@shared/astro";
import type { TechnicalResponse } from "@shared/technical";
import type { MLResponse } from "@shared/ml";
import type { NewsSentimentResponse } from "@shared/news";
import type { FusionResponse } from "@shared/fusion";

const zodiac = [
  { name: "Aries", aliases: ["mesha", "aries"] },
  { name: "Taurus", aliases: ["vrishabha", "taurus"] },
  { name: "Gemini", aliases: ["mithuna", "gemini"] },
  { name: "Cancer", aliases: ["karka", "cancer"] },
  { name: "Leo", aliases: ["simha", "leo"] },
  { name: "Virgo", aliases: ["kanya", "virgo"] },
  { name: "Libra", aliases: ["tula", "libra"] },
  { name: "Scorpio", aliases: ["vrischika", "scorpio"] },
  { name: "Sagittarius", aliases: ["dhanu", "sagittarius"] },
  { name: "Capricorn", aliases: ["makara", "capricorn"] },
  { name: "Aquarius", aliases: ["kumbha", "aquarius"] },
  { name: "Pisces", aliases: ["meena", "pisces"] },
];

const nakshatras = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu",
  "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta",
  "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula",
  "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha",
  "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

type AstroProfile = {
  rashi?: string;
  nakshatra?: string;
  nakshatra_pada?: number;
  lagna?: { sign?: string; degree?: number } | null;
  dasha?: { mahadasha?: string; antardasha?: string };
  numerology?: { life_path?: number };
};

interface ObservatorySceneProps {
  selectedStock: string | null;
  activeSection: number;
  marketState: string;
  quote: MarketQuote | null;
  stockAstroProfile: PersonalAlignmentResponse["stock_profile"] | null;
  personalAlignment: PersonalAlignmentResponse["personal_alignment"] | null;
  userAstroProfile: AstroProfile | null;
  agentStageIndex: number | null;
  researchSignals: {
    technical: TechnicalResponse | null;
    ml: MLResponse | null;
    news: NewsSentimentResponse | null;
    fusion: FusionResponse | null;
  };
}

function normalizeName(value: string | undefined) {
  return value?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim() ?? "";
}

function ZodiacInteraction({ rashi, nakshatra, pada }: { rashi?: string; nakshatra?: string; pada?: number }) {
  const rashiIndex = zodiac.findIndex((sign) => sign.aliases.some((alias) => normalizeName(rashi).includes(alias)));
  const nakshatraIndex = nakshatras.findIndex((name) => normalizeName(name) === normalizeName(nakshatra));
  const angle = rashiIndex >= 0 ? (rashiIndex / zodiac.length) * Math.PI * 2 - Math.PI / 2 : -Math.PI / 2;
  const signX = 500 + Math.cos(angle) * 204;
  const signY = 300 + Math.sin(angle) * 137;
  const point = (index: number, radiusX: number, radiusY: number) => {
    const theta = (index / 27) * Math.PI * 2 - Math.PI / 2;
    return [500 + Math.cos(theta) * radiusX, 300 + Math.sin(theta) * radiusY] as const;
  };

  return (
    <svg className="celestial-data-overlay" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-label="Backend-derived zodiac and nakshatra positions">
      <ellipse className="celestial-ring zodiac-interaction-ring" cx="500" cy="300" rx="204" ry="137" />
      <ellipse className="celestial-ring nakshatra-interaction-ring" cx="500" cy="300" rx="181" ry="121" />
      {zodiac.map((sign, index) => {
        const theta = (index / zodiac.length) * Math.PI * 2 - Math.PI / 2;
        const x = 500 + Math.cos(theta) * 204;
        const y = 300 + Math.sin(theta) * 137;
        return <circle key={sign.name} className="zodiac-node" cx={x} cy={y} r="3.5" />;
      })}
      {rashiIndex >= 0 && <g className="rashi-scroll-marker">
        <line className="rashi-connector" x1="500" y1="300" x2={signX} y2={signY} />
        <circle className="zodiac-node selected" cx={signX} cy={signY} r="10" />
        <circle className="zodiac-node-glow" cx={signX} cy={signY} r="17" />
      </g>}
      {nakshatras.map((name, index) => {
        const [x, y] = point(index, 181, 121);
        const selected = index === nakshatraIndex;
        return <circle key={name} className={`nakshatra-node${selected ? " selected" : ""}`} cx={x} cy={y} r={selected ? 7 : 2.2} />;
      })}
      {rashiIndex >= 0 && <g className="celestial-callout rashi-scroll-callout">
        <line x1={signX} y1={signY} x2={signX + 44} y2={signY - 31} />
        <text x={signX + 49} y={signY - 36}>YOUR RASHI</text>
        <text className="celestial-value" x={signX + 49} y={signY - 19}>{rashi?.toUpperCase()}</text>
      </g>}
      {nakshatraIndex >= 0 && <g className="nakshatra-callout">
        <text x="500" y="487" textAnchor="middle">NAKSHATRA · {nakshatra?.toUpperCase()} · PADA {pada ?? "—"}</text>
      </g>}
    </svg>
  );
}

function StockObject({ ticker, company, sector, quote, activeSection, researchSignals, alignment }: {
  ticker: string | null;
  company: string | null;
  sector: string | null;
  quote: MarketQuote | null;
  activeSection: number;
  researchSignals: ObservatorySceneProps["researchSignals"];
  alignment: PersonalAlignmentResponse["personal_alignment"] | null;
}) {
  const visible = Boolean(ticker && activeSection >= 2);
  const price = quote ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(quote.price) : null;
  return (
    <div className={`video-stock-object${visible ? " is-entered" : ""}`} aria-live="polite">
      {ticker && <>
        <span className="video-stock-kicker">OBJECT IN ORBIT · {quote?.marketState ?? "LOADING MARKET DATA"}</span>
        <strong>{ticker}</strong>
        <span>{company ?? "Loading company profile"}{sector ? ` · ${sector}` : ""}</span>
        <small>{price ?? "PRICE PENDING"}</small>
        <div className="video-stock-signals">
          <span>Q {typeof researchSignals.fusion?.quantitative.score === "number" ? researchSignals.fusion.quantitative.score.toFixed(2) : "—"}</span>
          <span>T {typeof researchSignals.technical?.signal.score === "number" ? researchSignals.technical.signal.score.toFixed(2) : "—"}</span>
          <span>N {typeof researchSignals.news?.signal.score === "number" ? researchSignals.news.signal.score.toFixed(2) : "—"}</span>
          <span>A {typeof alignment?.score === "number" ? alignment.score.toFixed(2) : "—"}</span>
        </div>
      </>}
    </div>
  );
}

export function ObservatoryScene({
  selectedStock,
  activeSection,
  marketState,
  quote,
  stockAstroProfile,
  personalAlignment,
  userAstroProfile,
  agentStageIndex,
  researchSignals,
}: ObservatorySceneProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const targetProgress = useRef(0);
  const frameRequest = useRef<number | null>(null);
  const duration = useRef(0);
  const progressRef = useRef(0);
  const reducedMotion = useRef(false);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion.current = motionPreference.matches;
    const updateScrollTarget = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetProgress.current = motionPreference.matches ? 0 : Math.min(1, Math.max(0, window.scrollY / maxScroll));
      if (frameRequest.current === null) frameRequest.current = window.requestAnimationFrame(scrub);
    };
    const scrub = () => {
      frameRequest.current = null;
      const delta = targetProgress.current - progressRef.current;
      progressRef.current += delta * 0.14;
      if (Math.abs(delta) < 0.001) progressRef.current = targetProgress.current;
      const videoAngle = `${progressRef.current * 180}deg`;
      video.parentElement?.style.setProperty("--video-angle", videoAngle);
      video.parentElement?.style.setProperty("--video-angle-inverse", `${-progressRef.current * 180}deg`);
      if (duration.current > 0) {
        const nextTime = progressRef.current * duration.current;
        if (Math.abs(video.currentTime - nextTime) > 0.045 && !video.seeking) {
          video.currentTime = nextTime;
        }
      }
      if (Math.abs(targetProgress.current - progressRef.current) >= 0.001) {
        frameRequest.current = window.requestAnimationFrame(scrub);
      }
    };
    const onLoadedMetadata = () => {
      duration.current = Number.isFinite(video.duration) ? video.duration : 0;
      updateScrollTarget();
    };
    const onSeeked = () => {
      if (Math.abs(video.currentTime - targetProgress.current * duration.current) > 0.045) updateScrollTarget();
    };
    const onMotionPreference = (event: MediaQueryListEvent) => {
      reducedMotion.current = event.matches;
      updateScrollTarget();
    };
    const onMediaError = () => console.error("The AstroStocks cinematic video could not be loaded.", video.error);
    window.addEventListener("scroll", updateScrollTarget, { passive: true });
    window.addEventListener("resize", updateScrollTarget, { passive: true });
    motionPreference.addEventListener("change", onMotionPreference);
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onMediaError);
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) onLoadedMetadata();
    updateScrollTarget();
    return () => {
      window.removeEventListener("scroll", updateScrollTarget);
      window.removeEventListener("resize", updateScrollTarget);
      motionPreference.removeEventListener("change", onMotionPreference);
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onMediaError);
      if (frameRequest.current !== null) window.cancelAnimationFrame(frameRequest.current);
    };
  }, []);

  return (
    <div className="observatory-canvas" data-section={activeSection} aria-label="Cinematic celestial video with application data overlays">
      <video
        ref={videoRef}
        className="observatory-video"
        src="/media/celestial-observatory.mp4"
        muted
        playsInline
        preload="metadata"
        disablePictureInPicture
        aria-hidden="true"
        onPlay={(event) => event.currentTarget.pause()}
      />
      <div className="observatory-video-shade" />
      <ZodiacInteraction rashi={userAstroProfile?.rashi} nakshatra={userAstroProfile?.nakshatra} pada={userAstroProfile?.nakshatra_pada} />
      <StockObject ticker={selectedStock} company={stockAstroProfile?.company ?? quote?.company ?? null} sector={stockAstroProfile?.sector ?? quote?.sector ?? null} quote={quote} activeSection={activeSection} researchSignals={researchSignals} alignment={personalAlignment} />
      <div className="video-frame-metadata">
        <span>SIDEREAL OBSERVATION · {userAstroProfile?.rashi?.toUpperCase() ?? "PROFILE PENDING"}</span>
        <span>MARKET STATE · {marketState.toUpperCase()}</span>
      </div>
      {agentStageIndex !== null && (
        <div className="video-research-workflow" aria-label="High-level research workflow">
          <strong>ANALYZING {selectedStock ?? "SELECTED STOCK"}</strong>
          {["UNDERSTANDING REQUEST", "MARKET", "TECHNICAL", "QUANTITATIVE", "NEWS", "ASTROLOGY", "NUMEROLOGY", "ALIGNMENT", "CRITIC", "SYNTHESIS"].map((label, index) => (
            <span key={label} className={index === agentStageIndex ? "current" : ""}>{label}</span>
          ))}
        </div>
      )}
      <div className="observatory-video-disclaimer">CINEMATIC VISUAL ONLY · LABELS WITHIN THE VIDEO ARE NOT ASTROLOGICAL DATA</div>
    </div>
  );
}
