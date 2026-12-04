import { useState } from "react";
import { ArrowUpRight, Check, LoaderCircle, LockKeyhole, Save, Sparkles } from "lucide-react";
import { Link } from "wouter";
import AppShell from "@/components/AppShell";
import NorthIndianKundli from "@/components/NorthIndianKundli";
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
  planetary_positions?: Record<string, { longitude?: number; sign: string; degree: number; retrograde: boolean }>;
  houses?: {
    method: string;
    ascendant: { longitude: number; sign: string; degree: number } | null;
    cusps: number[];
  };
  transits?: {
    as_of: string;
    source: string;
    planetary_positions: Record<string, { longitude?: number; sign: string; degree: number; retrograde: boolean }>;
  };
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
        houses: parsed.houses && typeof parsed.houses === "object" ? parsed.houses as CalculatedKundli["houses"] : undefined,
        transits: parsed.transits && typeof parsed.transits === "object" ? parsed.transits as CalculatedKundli["transits"] : undefined,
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
        houses: payload.houses,
        transits: payload.transits,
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
        houses: nextCalculated.houses,
        transits: nextCalculated.transits,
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
    <AppShell activePath="/kundli" pageEyebrow="Personal astrology">
      <section className="profile-intro">
        <div>
          <p className="page-kicker"><Sparkles size={13} /> PERSONAL SKY · DETERMINISTIC PROFILE</p>
          <h1>Your chart.<br /><em>Your coordinates.</em></h1>
          <p className="page-lede">Enter your birth details once, calculate your chart, then return to the workspace to choose a stock for your personal Vedic reading.</p>
        </div>
        <div className="profile-privacy"><LockKeyhole size={17} /><span>PRIVATE PROFILE<small>Saved in this browser. Sent to the research service only to calculate your chart.</small></span></div>
      </section>

      <section className="kundli-workspace" aria-label="Kundli profile">
        <form className="kundli-form" onSubmit={(event) => { event.preventDefault(); void calculateAndSave(); }}>
          <div className="product-section-heading">
            <div><p className="page-kicker">STEP 1 OF 2 · YOUR BIRTH DETAILS</p><h2>Calculate your Kundli</h2></div>
            <span className="section-index">LOCAL TIME · PLACE RESOLVED BY ENGINE</span>
          </div>
          <div className="kundli-input-grid">
            <label>Birth date<input type="date" value={inputs.birthDate} onChange={(event) => updateInput("birthDate", event.target.value)} required /></label>
            <label>Birth time<input type="time" value={inputs.birthTime} onChange={(event) => updateInput("birthTime", event.target.value)} required /><small>Use your local birth time. Example: 7:35 PM is 19:35.</small></label>
            <label className="field-wide">Birth place<input value={inputs.place} onChange={(event) => updateInput("place", event.target.value)} placeholder="e.g., Mumbai, Maharashtra, India" autoComplete="address-level2" required /><small>Enter city, state, and country so we can resolve the correct time zone. Example: Mumbai, Maharashtra, India.</small></label>
            <label>Numerology system<select value={inputs.numerologySystem} onChange={(event) => updateInput("numerologySystem", event.target.value as BirthInputs["numerologySystem"])}><option value="Pythagorean">Pythagorean</option><option value="Chaldean">Chaldean</option></select></label>
          </div>
          {error && <p className="kundli-error" role="alert">{error}</p>}
          <div className="kundli-form-footer">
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
              <div className="kundli-chart-layout north-kundli-layout">
                <NorthIndianKundli houses={calculated.houses} planetaryPositions={calculated.planetary_positions} />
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
              <section className="kundli-transits" aria-label="Current planetary transits">
                <div className="product-section-heading">
                  <div><p className="page-kicker">CURRENT SKY · SWISS EPHEMERIS</p><h3>Planetary transits</h3></div>
                  {calculated.transits?.as_of && <span className="section-index">{new Date(calculated.transits.as_of).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>}
                </div>
                {calculated.transits ? <div className="transit-list">{Object.entries(calculated.transits.planetary_positions).map(([planet, placement]) => <span key={planet}><small>{planet}{placement.retrograde ? " · Rx" : ""}</small><strong>{placement.sign} {placement.degree.toFixed(1)}°</strong></span>)}</div>
                  : <p className="kundli-pending">Current transit positions are unavailable for this saved chart. Recalculate to retrieve them from Swiss Ephemeris.</p>}
              </section>
              {calculated.provenance && <p className="kundli-provenance">RULESET {calculated.provenance.ruleset_version ?? "—"} · EPHEMERIS {calculated.provenance.ephemeris_version ?? "—"} · {calculated.provenance.calculation_timestamp ? new Date(calculated.provenance.calculation_timestamp).toLocaleString() : "CALCULATION TIME UNAVAILABLE"}</p>}
              <Link href="/" className="product-text-link">Step 2 · Analyze a stock with your chart <ArrowUpRight size={14} /></Link>
            </>
          ) : (
            <div className="kundli-empty">
              <ZodiacWheel rashi="" nakshatra="" />
              <div><strong>Your chart will appear here</strong><p>Enter your birth details and calculate to see your chart.</p></div>
            </div>
          )}
        </section>
      </section>

    </AppShell>
  );
}
