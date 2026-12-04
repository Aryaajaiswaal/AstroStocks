import { useCallback, useEffect, useMemo, useState } from "react";
import type { MarketQuote } from "@shared/market";
import { readWatchlist } from "@/lib/watchlist";
import { ObservatoryScene } from "@/components/Observatory/Scene";
import AstroWorkspace from "@/components/Observatory/AstroWorkspace";
import "./observatory.css";

type BirthProfile = {
  birthDate: string;
  birthTime: string;
  place: string;
  name?: string;
  numerologySystem: string;
};

type KundliResult = {
  rashi: string;
  nakshatra: string;
  nakshatra_pada: number;
  lagna: { longitude: number; sign: string; degree: number } | null;
  dasha: { system?: string; mahadasha?: string; antardasha?: string };
  planetary_positions?: Record<string, { sign: string; degree: number; retrograde: boolean }>;
  life_path?: number;
  numerology?: { life_path?: number };
  provenance?: { calculation_timestamp?: string; location_source?: string; ephemeris_version?: string; ruleset_version?: string };
};

type ObservatoryData = {
  quote: MarketQuote | null;
  alignment: import("@shared/astro").PersonalAlignmentResponse | null;
  technical: import("@shared/technical").TechnicalResponse | null;
  ml: import("@shared/ml").MLResponse | null;
  news: import("@shared/news").NewsSentimentResponse | null;
  fusion: import("@shared/fusion").FusionResponse | null;
};
type ObservatorySource = keyof ObservatoryData;
type PendingSources = Record<ObservatorySource, boolean>;

const emptyData: ObservatoryData = {
  quote: null,
  alignment: null,
  technical: null,
  ml: null,
  news: null,
  fusion: null,
};

const emptyProfile: BirthProfile = { birthDate: "", birthTime: "", place: "", numerologySystem: "Pythagorean" };

async function readPayload<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status}).`);
  return payload;
}

export default function Observatory() {
  const [profile, setProfile] = useState<BirthProfile>(emptyProfile);
  const [isDemoProfile, setIsDemoProfile] = useState(false);
  const [userSky, setUserSky] = useState<KundliResult | null>(null);
  const [watchlistQuotes, setWatchlistQuotes] = useState<MarketQuote[]>([]);
  const [selectedStock, setSelectedStock] = useState<string | null>(null);
  const [data, setData] = useState<ObservatoryData>(emptyData);
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [analysisAttempt, setAnalysisAttempt] = useState(0);
  const [pendingSources, setPendingSources] = useState<PendingSources>({ quote: false, alignment: false, technical: false, ml: false, news: false, fusion: false });
  const activeSection = selectedStock ? 3 : 0;
  const hasCalculatedProfile = !isDemoProfile && Boolean(profile.birthDate && profile.birthTime && profile.place);

  const loadProfile = useCallback(() => {
    const raw = localStorage.getItem("astro-profile");
    if (!raw) {
      setProfile(emptyProfile);
      setIsDemoProfile(false);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const nextProfile: BirthProfile = {
        birthDate: String(parsed.birthDate ?? ""),
        birthTime: String(parsed.birthTime ?? ""),
        place: String(parsed.place ?? ""),
        name: typeof parsed.name === "string" ? parsed.name : undefined,
        numerologySystem: String(parsed.numerologySystem ?? emptyProfile.numerologySystem),
      };
      setProfile(nextProfile);
      setIsDemoProfile(parsed.calculatedByEngine !== true);
    } catch (error) {
      console.error("Could not read the saved AstroStocks profile.", error);
      setProfile(emptyProfile);
      setIsDemoProfile(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
    window.addEventListener("astro-profile-updated", loadProfile);
    return () => window.removeEventListener("astro-profile-updated", loadProfile);
  }, [loadProfile]);

  useEffect(() => {
    const controller = new AbortController();
    const loadWatchlist = async () => {
      const symbols = readWatchlist();
      if (!symbols.length) { setWatchlistQuotes([]); return; }
      try {
        const response = await fetch(`/api/market/quotes?symbols=${symbols.join(",")}`, { signal: controller.signal, headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error("Watchlist quotes unavailable");
        const payload = await response.json() as { quotes?: MarketQuote[] };
        if (!controller.signal.aborted) setWatchlistQuotes(payload.quotes ?? []);
      } catch { if (!controller.signal.aborted) setWatchlistQuotes([]); }
    };
    void loadWatchlist();
    window.addEventListener("astro-watchlist-updated", loadWatchlist);
    const timer = window.setInterval(loadWatchlist, 60_000);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("astro-watchlist-updated", loadWatchlist); };
  }, []);

  useEffect(() => {
    if (!hasCalculatedProfile) {
      setUserSky(null);
      setProfileLoading(false);
      return;
    }
    const controller = new AbortController();
    setProfileLoading(true);
    fetch("/api/analysis/kundli", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(profile),
      signal: controller.signal,
    })
      .then(readPayload<KundliResult>)
      .then(setUserSky)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setUserSky(null);
          console.error("Kundli profile is unavailable.", error);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setProfileLoading(false);
      });
    return () => controller.abort();
  }, [profile, hasCalculatedProfile]);

  useEffect(() => {
    if (!selectedStock) {
      setData(emptyData);
      setLoading(false);
      setErrors([]);
      setPendingSources({ quote: false, alignment: false, technical: false, ml: false, news: false, fusion: false });
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setData(emptyData);
    setErrors([]);

    const requests: Array<{ key: ObservatorySource; promise: Promise<unknown> }> = [
      { key: "quote", promise: fetch(`/api/market/quotes?symbols=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal }).then(readPayload<{ quotes: MarketQuote[] }>).then((result) => result.quotes[0] ?? null) },
      ...(hasCalculatedProfile ? [{ key: "alignment" as const, promise: fetch("/api/analysis/personalized", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ symbol: selectedStock, profile }), signal }).then(readPayload<import("@shared/astro").PersonalAlignmentResponse>).then((value) => {
        if (!value.personal_alignment?.component_availability || !Array.isArray(value.personal_alignment.limitations)) throw new Error("The research engine needs a restart/update before its current alignment can be shown.");
        return value;
      }) }] : []),
      { key: "technical", promise: fetch(`/api/analysis/technical?symbol=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal }).then(readPayload<import("@shared/technical").TechnicalResponse>) },
      { key: "ml", promise: fetch(`/api/analysis/ml?symbol=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal }).then(readPayload<import("@shared/ml").MLResponse>) },
      { key: "news", promise: fetch(`/api/analysis/news?symbol=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal }).then(readPayload<import("@shared/news").NewsSentimentResponse>) },
      { key: "fusion", promise: fetch("/api/analysis/fusion", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ symbol: selectedStock, ...(hasCalculatedProfile ? { profile } : {}) }), signal }).then(readPayload<import("@shared/fusion").FusionResponse>) },
    ];

    const pending = { quote: false, alignment: false, technical: false, ml: false, news: false, fusion: false };
    for (const request of requests) pending[request.key] = true;
    setPendingSources(pending);
    let remaining = requests.length;
    for (const { key, promise } of requests) {
      promise
        .then((value) => {
          if (!signal.aborted) setData((current) => ({ ...current, [key]: value }));
        })
        .catch((reason: unknown) => {
          if (signal.aborted) return;
          const detail = reason instanceof Error ? reason.message : "The source could not be reached.";
          const message = `${key === "ml" ? "ML" : key === "alignment" ? "Kundli alignment" : key.charAt(0).toUpperCase() + key.slice(1)}: ${detail}`;
          setErrors((current) => current.includes(message) ? current : [...current, message]);
        })
        .finally(() => {
          if (signal.aborted) return;
          setPendingSources((current) => ({ ...current, [key]: false }));
          remaining -= 1;
          if (remaining === 0) setLoading(false);
        });
    }

    return () => controller.abort();
  }, [selectedStock, profile, hasCalculatedProfile, analysisAttempt]);

  const sceneState = useMemo(() => ({
    selectedStock,
    activeSection,
    agentStageIndex: null,
    marketState: data.quote?.marketState ?? "awaiting selection",
    quote: data.quote,
    stockAstroProfile: data.alignment?.stock_profile ?? null,
    personalAlignment: data.alignment?.personal_alignment ?? null,
    userAstroProfile: userSky,
    researchSignals: { technical: data.technical, ml: data.ml, news: data.news, fusion: data.fusion },
  }), [selectedStock, activeSection, data.quote, data.alignment, data.technical, data.ml, data.news, data.fusion, userSky]);

  return (
    <div className="observatory-app">
      <ObservatoryScene {...sceneState} />
      <AstroWorkspace
        selectedStock={selectedStock}
        onSelectStock={setSelectedStock}
        watchlistQuotes={watchlistQuotes}
        profile={userSky ? { ...userSky, ...data.alignment?.user_profile, planetary_positions: userSky.planetary_positions } : data.alignment?.user_profile ?? null}
        profileLoading={profileLoading}
        quote={data.quote}
        alignment={data.alignment}
        technical={data.technical}
        ml={data.ml}
        news={data.news}
        fusion={data.fusion}
        loading={loading}
        errors={errors}
        pendingSources={pendingSources}
        onRetry={() => setAnalysisAttempt((current) => current + 1)}
      />
    </div>
  );
}
