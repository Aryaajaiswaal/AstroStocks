import { useState } from "react";
import { ArrowUpRight, Check, ChevronRight, LoaderCircle, LockKeyhole, Save, Sparkles } from "lucide-react";
import { Link } from "wouter";
import AppShell from "@/components/AppShell";
import ZodiacWheel from "@/components/ZodiacWheel";

type BirthInputs = {
  birthDate: string;
  birthTime: string;
  place: string;
  numerologySystem: "Pythagorean" | "Chaldean";
};

type CalculatedKundli = {
  rashi: string;
  nakshatra: string;
  nakshatra_pada: number;
  lagna: { longitude: number; sign: string; degree: number } | null;
  dasha: { system?: string; mahadasha?: string; antardasha?: string };
  life_path?: number;
  numerology?: { life_path?: number; system?: "Pythagorean" | "Chaldean" };
  planetary_positions?: Record<string, { sign: string; degree: number; retrograde: boolean }>;
  label?: string;
  provenance?: { calculation_timestamp?: string; location_source?: string; ruleset_version?: string; ephemeris_version?: string };
};

const emptyInputs: BirthInputs = { birthDate: "", birthTime: "", place: "", numerologySystem: "Pythagorean" };
const emptyCalculated: CalculatedKundli = { rashi: "", nakshatra: "", nakshatra_pada: 0, lagna: null, dasha: {} };

function readStoredProfile() {
  const raw = localStorage.getItem("astro-profile");
  if (!raw) return { inputs: emptyInputs, calculated: emptyCalculated, engineCalculated: false };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      inputs: {
        birthDate: typeof parsed.birthDate === "string" ? parsed.birthDate : "",
        birthTime: typeof parsed.birthTime === "string" ? parsed.birthTime : "",
        place: typeof parsed.place === "string" ? parsed.place : "",
        numerologySystem: parsed.numerologySystem === "Chaldean" ? "Chaldean" as const : "Pythagorean" as const,
      },
      calculated: {
        rashi: typeof parsed.rashi === "string" ? parsed.rashi : "",
        nakshatra: typeof parsed.nakshatra === "string" ? parsed.nakshatra : "",
        nakshatra_pada: typeof parsed.nakshatra_pada === "number" ? parsed.nakshatra_pada : 0,
        lagna: parsed.lagna && typeof parsed.lagna === "object" ? parsed.lagna as CalculatedKundli["lagna"] : null,
        dasha: parsed.dasha && typeof parsed.dasha === "object" ? parsed.dasha as CalculatedKundli["dasha"] : {},
        life_path: typeof parsed.life_path === "number" ? parsed.life_path : Number(parsed.lifePath) || undefined,
        numerology: parsed.numerology && typeof parsed.numerology === "object" ? parsed.numerology as CalculatedKundli["numerology"] : undefined,
        planetary_positions: parsed.planetary_positions && typeof parsed.planetary_positions === "object"
          ? parsed.planetary_positions as CalculatedKundli["planetary_positions"]
          : undefined,
        label: typeof parsed.label === "string" ? parsed.label : undefined,
        provenance: parsed.provenance && typeof parsed.provenance === "object" ? parsed.provenance as CalculatedKundli["provenance"] : undefined,
      },
      engineCalculated: parsed.calculatedByEngine === true,
    };
  } catch (error) {
    console.error("Could not read the saved AstroStocks profile.", error);
    return { inputs: emptyInputs, calculated: emptyCalculated, engineCalculated: false };
  }
}

export function Profile() {
  const [stored] = useState(readStoredProfile);
  const [inputs, setInputs] = useState<BirthInputs>(stored.inputs);
  const [calculated, setCalculated] = useState<CalculatedKundli>(stored.calculated);
  const [profileVerified, setProfileVerified] = useState(stored.engineCalculated);
  const [inputsChanged, setInputsChanged] = useState(false);
  const [saved, setSaved] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState("");

  const updateInput = (key: keyof BirthInputs, value: string) => {
    setSaved(false);
    setError("");
    setInputsChanged(true);
    setInputs((current) => ({ ...current, [key]: value }));
  };

  const calculateAndSave = async () => {
    if (!inputs.birthDate || !inputs.birthTime || !inputs.place.trim()) {
      setError("Enter your birth date, local birth time, and place to calculate a chart.");
      return;
    }
    setCalculating(true);
    setError("");
    try {
      const response = await fetch("/api/analysis/kundli", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          birthDate: inputs.birthDate,
          birthTime: inputs.birthTime,
          place: inputs.place.trim(),
          numerologySystem: inputs.numerologySystem,
        }),
      });
      const payload = await response.json() as CalculatedKundli & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "The research engine could not calculate this chart.");
      const nextCalculated: CalculatedKundli = {
        rashi: payload.rashi,
        nakshatra: payload.nakshatra,
        nakshatra_pada: payload.nakshatra_pada,
        lagna: payload.lagna,
        dasha: payload.dasha ?? {},
        life_path: payload.life_path ?? payload.numerology?.life_path,
        numerology: payload.numerology,
        planetary_positions: payload.planetary_positions,
        label: payload.label ?? "CALCULATED BY ASTRO ENGINE",
        provenance: payload.provenance,
      };
      const toStore = {
        ...inputs,
        place: inputs.place.trim(),
        rashi: nextCalculated.rashi,
        nakshatra: nextCalculated.nakshatra,
        nakshatra_pada: nextCalculated.nakshatra_pada,
        lagna: nextCalculated.lagna,
        dasha: nextCalculated.dasha,
        lifePath: String(nextCalculated.life_path ?? ""),
        life_path: nextCalculated.life_path,
        numerology: nextCalculated.numerology,
        planetary_positions: nextCalculated.planetary_positions,
        label: nextCalculated.label,
        provenance: nextCalculated.provenance,
        calculatedByEngine: true,
      };
      localStorage.setItem("astro-profile", JSON.stringify(toStore));
      setCalculated(nextCalculated);
      setProfileVerified(true);
      setInputsChanged(false);
      window.dispatchEvent(new Event("astro-profile-updated"));
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The research engine could not calculate this chart.");
    } finally {
      setCalculating(false);
    }
  };

  const hasCalculatedProfile = profileVerified && Boolean(calculated.rashi && calculated.nakshatra);
  const dashaLabel = calculated.dasha.mahadasha
    ? `${calculated.dasha.mahadasha}${calculated.dasha.antardasha ? ` / ${calculated.dasha.antardasha}` : ""}`
    : null;

  return (
    <AppShell activePath="/profile" pageEyebrow="My Kundli">
      <section className="profile-intro">
        <div>
          <p className="page-kicker"><Sparkles size={13} /> PERSONAL SKY · DETERMINISTIC PROFILE</p>
          <h1>Your chart.<br /><em>Your coordinates.</em></h1>
          <p className="page-lede">Birth details become a calculated reference point for your personal lens. The calculations come from the research engine; their astrological interpretation is belief-based, not a validated market predictor.</p>
        </div>
        <div className="profile-privacy"><LockKeyhole size={15} /><span>DATA &amp; STORAGE<small>Saved in this browser. Sent to the research service to calculate your profile and related analysis.</small></span></div>
      </section>

      <section className="kundli-workspace" aria-label="Kundli profile">
        <form className="kundli-form" onSubmit={(event) => { event.preventDefault(); void calculateAndSave(); }}>
          <div className="product-section-heading">
            <div><p className="page-kicker">01 · BIRTH INPUTS</p><h2>Set the reference sky</h2></div>
            <span className="section-index">LOCAL TIME · PLACE RESOLVED BY ENGINE</span>
          </div>
          <div className="kundli-input-grid">
            <label>Birth date<input type="date" value={inputs.birthDate} onChange={(event) => updateInput("birthDate", event.target.value)} required /></label>
            <label>Birth time<input type="time" value={inputs.birthTime} onChange={(event) => updateInput("birthTime", event.target.value)} required /></label>
            <label className="field-wide">Birth place<input value={inputs.place} onChange={(event) => updateInput("place", event.target.value)} placeholder="City, region, country" autoComplete="address-level2" required /><small>Use a recognizable place name; the engine resolves its coordinates and timezone.</small></label>
            <label>Numerology system<select value={inputs.numerologySystem} onChange={(event) => updateInput("numerologySystem", event.target.value as BirthInputs["numerologySystem"])}><option value="Pythagorean">Pythagorean</option><option value="Chaldean">Chaldean</option></select></label>
          </div>
          {error && <p className="kundli-error" role="alert">{error}</p>}
          <div className="kundli-form-footer">
            <span>Calculation runs on the AstroStocks research service. Exact birth inputs are not model-generated chart facts.</span>
            <button className="product-button primary" type="submit" disabled={calculating}>{calculating ? <><LoaderCircle size={15} className="spin" /> CALCULATING</> : saved ? <><Check size={15} /> PROFILE SAVED</> : <><Save size={15} /> CALCULATE CHART</>}</button>
          </div>
        </form>

        <section className={`kundli-result${hasCalculatedProfile ? " has-result" : ""}`} aria-live="polite">
          <div className="product-section-heading">
            <div><p className="page-kicker">02 · ENGINE-DERIVED FACTS</p><h2>Your sky</h2></div>
            {calculated.provenance?.ephemeris_version && <span className="section-index">{calculated.provenance.ephemeris_version}</span>}
          </div>
          {hasCalculatedProfile ? (
            <>
              {inputsChanged && <p className="kundli-pending">The chart below is your last successful calculation. New inputs take effect only after recalculation; the saved profile remains active until then.</p>}
              <div className="kundli-chart-layout">
                <ZodiacWheel rashi={calculated.rashi} nakshatra={calculated.nakshatra} />
                <div className="kundli-facts">
                  <div><span>RASHI</span><strong>{calculated.rashi}</strong></div>
                  <div><span>NAKSHATRA · PADA</span><strong>{calculated.nakshatra} · {calculated.nakshatra_pada || "—"}</strong></div>
                  <div><span>LAGNA</span><strong>{calculated.lagna?.sign ?? "Unavailable"}</strong></div>
                  <div><span>CURRENT DASHA</span><strong>{dashaLabel ?? "Unavailable"}</strong></div>
                  <div><span>LIFE PATH · {calculated.numerology?.system ?? inputs.numerologySystem.toUpperCase()}</span><strong>{calculated.life_path ?? "Unavailable"}</strong></div>
                </div>
              </div>
              {calculated.planetary_positions && Object.keys(calculated.planetary_positions).length > 0 && <div className="planetary-list">
                <p className="page-kicker">PLANETARY POSITIONS · ENGINE RESPONSE</p>
                <div>{Object.entries(calculated.planetary_positions).map(([planet, placement]) => <span key={planet}><small>{planet}{placement.retrograde ? " · Rx" : ""}</small><strong>{placement.sign} {placement.degree.toFixed(1)}°</strong></span>)}</div>
              </div>}
              {calculated.provenance && <p className="kundli-provenance">RULESET {calculated.provenance.ruleset_version ?? "—"} · EPHEMERIS {calculated.provenance.ephemeris_version ?? "—"} · {calculated.provenance.calculation_timestamp ? new Date(calculated.provenance.calculation_timestamp).toLocaleString() : "CALCULATION TIME UNAVAILABLE"}</p>}
              <Link href="/compare" className="product-text-link">Explore alignment in Compare <ArrowUpRight size={14} /></Link>
            </>
          ) : (
            <div className="kundli-empty">
              <ZodiacWheel rashi="" nakshatra="" />
              <div><strong>Awaiting a calculated chart</strong><p>Enter birth details and calculate to reveal engine-returned placements. Nothing is inferred or filled in before then.</p></div>
            </div>
          )}
        </section>
      </section>

      <aside className="profile-caveat"><Sparkles size={14} /><p><strong>A personal interpretation, not a market forecast.</strong> AstroStocks keeps empirical market evidence separate from its belief-based astrology and numerology lens.</p><Link href="/compare">Continue to research <ChevronRight size={14} /></Link></aside>
    </AppShell>
  );
}
