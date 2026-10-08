import { useCallback, useEffect, useMemo, useState } from "react";
import type { MarketQuote } from "@shared/market";
import { demoProfile } from "@/data/astrostocks";
import { ObservatoryScene } from "@/components/Observatory/Scene";
import { ObservatoryOverlay } from "@/components/Observatory/Overlay";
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

const emptyData: ObservatoryData = {
  quote: null,
  alignment: null,
  technical: null,
  ml: null,
  news: null,
  fusion: null,
};

const sampleProfile: BirthProfile = {
  birthDate: demoProfile.birthDate,
  birthTime: demoProfile.birthTime,
  place: demoProfile.place,
  numerologySystem: demoProfile.numerologySystem,
};

async function readPayload<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status}).`);
  return payload;
}

export default function Observatory() {
  const [profile, setProfile] = useState<BirthProfile>(sampleProfile);
  const [isDemoProfile, setIsDemoProfile] = useState(true);
  const [userSky, setUserSky] = useState<KundliResult | null>(null);
  const [selectedStock, setSelectedStock] = useState<string | null>(null);
  const [data, setData] = useState<ObservatoryData>(emptyData);
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [activeSection, setActiveSection] = useState(0);
  const [agentStageIndex, setAgentStageIndex] = useState<number | null>(null);

  const loadProfile = useCallback(() => {
    const raw = localStorage.getItem("astro-profile");
    if (!raw) {
      setProfile(sampleProfile);
      setIsDemoProfile(true);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const nextProfile: BirthProfile = {
        birthDate: String(parsed.birthDate ?? sampleProfile.birthDate),
        birthTime: String(parsed.birthTime ?? sampleProfile.birthTime),
        place: String(parsed.place ?? sampleProfile.place),
        name: typeof parsed.name === "string" ? parsed.name : undefined,
        numerologySystem: String(parsed.numerologySystem ?? sampleProfile.numerologySystem),
      };
      setProfile(nextProfile);
      setIsDemoProfile(parsed.calculatedByEngine !== true);
    } catch (error) {
      console.error("Could not read the saved AstroStocks profile.", error);
      setProfile(sampleProfile);
      setIsDemoProfile(true);
    }
  }, []);

  useEffect(() => {
    loadProfile();
    window.addEventListener("astro-profile-updated", loadProfile);
    return () => window.removeEventListener("astro-profile-updated", loadProfile);
  }, [loadProfile]);

  useEffect(() => {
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
  }, [profile]);

  useEffect(() => {
    if (!selectedStock) {
      setData(emptyData);
      setLoading(false);
      setErrors([]);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setData(emptyData);
    setErrors([]);

    const requests = [
      fetch(`/api/market/quotes?symbols=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal })
        .then(readPayload<{ quotes: MarketQuote[] }>)
        .then((result) => ({ key: "quote" as const, value: result.quotes[0] ?? null })),
      fetch("/api/analysis/personalized", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ symbol: selectedStock, profile }), signal })
        .then(readPayload<import("@shared/astro").PersonalAlignmentResponse>)
        .then((value) => {
          if (!value.personal_alignment?.component_availability || !Array.isArray(value.personal_alignment.limitations)) {
            throw new Error("The research engine needs a restart/update before its current alignment can be shown.");
          }
          return { key: "alignment" as const, value };
        }),
      fetch(`/api/analysis/technical?symbol=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal })
        .then(readPayload<import("@shared/technical").TechnicalResponse>)
        .then((value) => ({ key: "technical" as const, value })),
      fetch(`/api/analysis/ml?symbol=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal })
        .then(readPayload<import("@shared/ml").MLResponse>)
        .then((value) => ({ key: "ml" as const, value })),
      fetch(`/api/analysis/news?symbol=${encodeURIComponent(selectedStock)}`, { headers: { Accept: "application/json" }, signal })
        .then(readPayload<import("@shared/news").NewsSentimentResponse>)
        .then((value) => ({ key: "news" as const, value })),
      fetch("/api/analysis/fusion", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ symbol: selectedStock, profile }), signal })
        .then(readPayload<import("@shared/fusion").FusionResponse>)
        .then((value) => ({ key: "fusion" as const, value })),
    ];

    Promise.allSettled(requests).then((results) => {
      if (signal.aborted) return;
      const next = { ...emptyData };
      const nextErrors: string[] = [];
      for (const result of results) {
        if (result.status === "rejected") {
          if (result.reason instanceof Error) nextErrors.push(result.reason.message);
          else nextErrors.push("A research data source could not be reached.");
          continue;
        }
        const { key, value } = result.value;
        next[key] = value as never;
      }
      setData(next);
      setErrors([...new Set(nextErrors)]);
      setLoading(false);
    });

    return () => controller.abort();
  }, [selectedStock, profile]);

  useEffect(() => {
    const onScroll = () => {
      const marker = window.scrollY + window.innerHeight * 0.5;
      const sections = Array.from(document.querySelectorAll<HTMLElement>(".obs-section"));
      const visibleSection = sections.reduce((active, section, index) => section.offsetTop <= marker ? index : active, 0);
      setActiveSection(visibleSection);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const sceneState = useMemo(() => ({
    selectedStock,
    activeSection,
    agentStageIndex,
    marketState: data.quote?.marketState ?? "awaiting selection",
    quote: data.quote,
    stockAstroProfile: data.alignment?.stock_profile ?? null,
    personalAlignment: data.alignment?.personal_alignment ?? null,
    userAstroProfile: userSky,
    researchSignals: { technical: data.technical, ml: data.ml, news: data.news, fusion: data.fusion },
  }), [selectedStock, activeSection, agentStageIndex, data.quote, data.alignment, data.technical, data.ml, data.news, data.fusion, userSky]);

  return (
    <div className="observatory-app">
      <ObservatoryScene {...sceneState} />
      <ObservatoryOverlay
        selectedStock={selectedStock}
        onSelectStock={setSelectedStock}
        activeSection={activeSection}
        profile={userSky ? { ...userSky, ...data.alignment?.user_profile, planetary_positions: userSky.planetary_positions } : data.alignment?.user_profile ?? null}
        profileLoading={profileLoading}
        isDemoProfile={isDemoProfile}
        quote={data.quote}
        alignment={data.alignment}
        technical={data.technical}
        ml={data.ml}
        news={data.news}
        fusion={data.fusion}
        loading={loading}
        errors={errors}
        onAgentStageChange={setAgentStageIndex}
        agentProfile={{
          birthDate: profile.birthDate,
          birthTime: profile.birthTime,
          place: profile.place,
          numerologySystem: profile.numerologySystem,
          calculatedByEngine: isDemoProfile ? "" : "true",
          rashi: userSky?.rashi ?? "",
          nakshatra: userSky?.nakshatra ?? "",
          nakshatra_pada: String(userSky?.nakshatra_pada ?? ""),
          dasha: userSky?.dasha?.mahadasha ?? "",
          lifePath: String(userSky?.life_path ?? userSky?.numerology?.life_path ?? ""),
        }}
      />
    </div>
  );
}
