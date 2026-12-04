import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, LoaderCircle, Orbit, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import AppShell from "@/components/AppShell";

type PlanetPlacement = { sign: string; degree: number; retrograde: boolean };
type TransitData = { as_of: string; source: string; planetary_positions: Record<string, PlanetPlacement> };
type SavedProfile = { birthDate?: string; birthTime?: string; place?: string; numerologySystem?: string; calculatedByEngine?: boolean; transits?: TransitData };

const planetFacts: Record<string, { alias: string; theme: string; note: string }> = {
  Sun: { alias: "Surya", theme: "Purpose and leadership", note: "In traditional astrology, the Sun is linked with confidence, leadership, and public roles." },
  Moon: { alias: "Chandra", theme: "Feelings and public mood", note: "The Moon is traditionally linked with feelings, habits, and changes in public mood." },
  Mars: { alias: "Mangal", theme: "Action and competition", note: "Mars is traditionally linked with action, drive, and competitive energy." },
  Mercury: { alias: "Budha", theme: "Trade and communication", note: "Mercury is traditionally linked with trade, numbers, learning, and communication." },
  Jupiter: { alias: "Guru", theme: "Learning and growth", note: "Jupiter is traditionally linked with learning, guidance, and expansion." },
  Venus: { alias: "Shukra", theme: "Value and comfort", note: "Venus is traditionally linked with value, comfort, art, and relationships." },
  Saturn: { alias: "Shani", theme: "Discipline and patience", note: "Saturn is traditionally linked with discipline, limits, and long-term effort." },
  Rahu: { alias: "Rahu", theme: "Change and new ideas", note: "Rahu is traditionally linked with ambition, unusual ideas, and sudden change." },
  Ketu: { alias: "Ketu", theme: "Focus and letting go", note: "Ketu is traditionally linked with focus, reflection, and letting go." },
};

export default function AstroInsights() {
  const [profile, setProfile] = useState<SavedProfile | null>(null);
  const [transits, setTransits] = useState<TransitData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const hasChart = Boolean(profile?.calculatedByEngine && profile.birthDate && profile.birthTime && profile.place);

  const refreshTransits = useCallback(async (saved: SavedProfile) => {
    if (!saved.calculatedByEngine || !saved.birthDate || !saved.birthTime || !saved.place) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/analysis/kundli", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ birthDate: saved.birthDate, birthTime: saved.birthTime, place: saved.place, numerologySystem: saved.numerologySystem ?? "Pythagorean" }),
      });
      const payload = await response.json() as { transits?: TransitData; error?: string };
      if (!response.ok || !payload.transits?.planetary_positions) throw new Error(payload.error ?? "Current planetary positions are unavailable.");
      setTransits(payload.transits);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh current planetary positions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadProfile = () => {
      try {
        const raw = localStorage.getItem("astro-profile");
        const saved = raw ? JSON.parse(raw) as SavedProfile : null;
        setProfile(saved);
        if (saved?.transits?.planetary_positions) setTransits(saved.transits);
        if (saved) void refreshTransits(saved);
      } catch {
        setProfile(null);
        setTransits(null);
      }
    };
    loadProfile();
    window.addEventListener("astro-profile-updated", loadProfile);
    return () => window.removeEventListener("astro-profile-updated", loadProfile);
  }, [refreshTransits]);

  const placements = Object.entries(transits?.planetary_positions ?? {}).filter(([name]) => planetFacts[name]);

  return <AppShell activePath="/astro-insights" pageEyebrow="Astro Insights">
    <section className="astro-insights-heading">
      <div><p className="page-kicker"><Orbit size={14} /> NAVAGRAHA · CURRENT SKY</p><h1>Navagraha Market Observatory</h1><p>Current planetary positions and their traditional meanings, shown as a learning guide.</p></div>
      {transits && <button className="product-button" type="button" onClick={() => profile && void refreshTransits(profile)} disabled={loading}>{loading ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />} {loading ? "Refreshing…" : "Refresh current sky"}</button>}
    </section>

    <div className="astro-insights-disclaimer"><Sparkles size={16} /><span>Astrological meanings are traditional beliefs. They do not provide reliable evidence about stock prices or future returns.</span></div>
    {error && <div className="dashboard-alert" role="status"><TriangleAlert size={16} /><span>{error}</span></div>}

    {!hasChart ? <section className="astro-insights-empty"><Orbit size={30} /><div><h2>Set up your Kundli first</h2><p>Your chart lets Astro Insights show the latest sky alongside your saved profile. Birth details stay in this browser and are sent to the astrology engine only when calculating or refreshing a chart.</p><Link className="product-button" href="/kundli">Set up My Kundli <ArrowUpRight size={14} /></Link></div></section>
      : loading && !transits ? <div className="dashboard-empty"><LoaderCircle size={20} className="spin" /><span>Loading current planetary positions…</span></div>
        : placements.length ? <>
          <div className="astro-insights-meta"><span>{transits?.source ?? "Swiss Ephemeris"} · {transits?.as_of ? new Date(transits.as_of).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Saved chart"}</span><span>Based on your calculated Kundli</span></div>
          <section className="astro-insights-grid" aria-label="Current planetary positions and traditional meanings">
            {placements.map(([name, placement]) => {
              const fact = planetFacts[name];
              return <article className="astro-insight-card" key={name}>
                <div className="astro-insight-card-heading"><span className="astro-insight-symbol"><Orbit size={19} /></span><h2>{name} <small>({fact.alias})</small></h2><b>{fact.theme}</b></div>
                <p className="astro-insight-position">{placement.sign} · {placement.degree.toFixed(1)}°{placement.retrograde ? " · Retrograde" : " · Direct"}</p>
                <p>{fact.note}</p>
                <span className="astro-insight-label">TRADITIONAL ASTROLOGY THEME</span>
              </article>;
            })}
          </section>
          <section className="astro-insights-muhurat"><h2>Market timing windows</h2><p>Muhurat trading times are not calculated by the current engine, so no timing windows are shown.</p></section>
        </> : <section className="astro-insights-empty"><TriangleAlert size={24} /><div><h2>Transit positions are unavailable</h2><p>Refresh the current sky or recalculate your birth chart.</p><Link href="/kundli">Open My Kundli <ArrowUpRight size={14} /></Link></div></section>}
  </AppShell>;
}
