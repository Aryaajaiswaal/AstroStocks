import { useEffect, useState } from "react";
import { ArrowUpRight, Check, ChevronRight, LoaderCircle, LockKeyhole, Save, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "wouter";
import AppShell from "@/components/AppShell";
import { demoProfile } from "@/data/astrostocks";

type BirthInputs = {
  birthDate: string;
  birthTime: string;
  place: string;
  name?: string;
  numerologySystem: string;
};

type CalculatedKundli = {
  rashi: string;
  nakshatra: string;
  nakshatra_pada: number;
  lagna: { longitude: number; sign: string; degree: number } | null;
  dasha: { system?: string; mahadasha?: string; antardasha?: string };
  life_path?: number;
  numerology?: { life_path?: number; system?: "Pythagorean" | "Chaldean" };
  label?: string;
  provenance?: { calculation_timestamp?: string; location_source?: string };
};

const emptyCalculated: CalculatedKundli = {
  rashi: "",
  nakshatra: "",
  nakshatra_pada: 0,
  lagna: null,
  dasha: {},
};

function loadStored(): { inputs: BirthInputs; calculated: CalculatedKundli } {
  const raw = localStorage.getItem("astro-profile");
  if (!raw) {
    return {
      inputs: {
        birthDate: demoProfile.birthDate,
        birthTime: demoProfile.birthTime,
        place: demoProfile.place,
        numerologySystem: demoProfile.numerologySystem,
      },
      calculated: emptyCalculated,
    };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      inputs: {
        birthDate: String(parsed.birthDate ?? demoProfile.birthDate),
        birthTime: String(parsed.birthTime ?? demoProfile.birthTime),
        place: String(parsed.place ?? demoProfile.place),
        name: typeof parsed.name === "string" ? parsed.name : undefined,
        numerologySystem: String(parsed.numerologySystem ?? "Pythagorean"),
      },
      calculated: {
        rashi: String(parsed.rashi ?? ""),
        nakshatra: String(parsed.nakshatra ?? ""),
        nakshatra_pada: Number(parsed.nakshatra_pada ?? 0),
        lagna: (parsed.lagna as CalculatedKundli["lagna"]) ?? null,
        dasha: (parsed.dasha as CalculatedKundli["dasha"]) ?? {},
        life_path: typeof parsed.lifePath === "string" || typeof parsed.lifePath === "number"
          ? Number(parsed.lifePath)
          : typeof parsed.life_path === "number"
            ? parsed.life_path
            : undefined,
        label: typeof parsed.label === "string" ? parsed.label : undefined,
        provenance: parsed.provenance as CalculatedKundli["provenance"],
      },
    };
  } catch {
    return {
      inputs: {
        birthDate: demoProfile.birthDate,
        birthTime: demoProfile.birthTime,
        place: demoProfile.place,
        numerologySystem: demoProfile.numerologySystem,
      },
      calculated: emptyCalculated,
    };
  }
}

export function Profile() {
  const stored = loadStored();
  const [inputs, setInputs] = useState<BirthInputs>(stored.inputs);
  const [calculated, setCalculated] = useState<CalculatedKundli>(stored.calculated);
  const [saved, setSaved] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState("");

  const updateInput = (key: keyof BirthInputs, value: string) => {
    setSaved(false);
    setError("");
    setInputs((current) => ({ ...current, [key]: value }));
  };

  const calculateAndSave = async () => {
    if (!inputs.birthDate || !inputs.birthTime || !inputs.place) {
      setError("Birth date, birth time, and birth place are required.");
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
          place: inputs.place,
          name: inputs.name,
          numerologySystem: inputs.numerologySystem,
        }),
      });
      const payload = await response.json() as CalculatedKundli & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not calculate Kundli.");
      const nextCalculated: CalculatedKundli = {
        rashi: payload.rashi,
        nakshatra: payload.nakshatra,
        nakshatra_pada: payload.nakshatra_pada,
        lagna: payload.lagna,
        dasha: payload.dasha ?? {},
        life_path: payload.life_path ?? payload.numerology?.life_path,
        numerology: payload.numerology,
        label: payload.label ?? "CALCULATED BY ASTRO ENGINE",
        provenance: payload.provenance,
      };
      setCalculated(nextCalculated);
      const toStore = {
        birthDate: inputs.birthDate,
        birthTime: inputs.birthTime,
        place: inputs.place,
        name: inputs.name,
        numerologySystem: inputs.numerologySystem,
        rashi: nextCalculated.rashi,
        nakshatra: nextCalculated.nakshatra,
        nakshatra_pada: nextCalculated.nakshatra_pada,
        lagna: nextCalculated.lagna,
        dasha: nextCalculated.dasha,
        lifePath: String(nextCalculated.life_path ?? ""),
        life_path: nextCalculated.life_path,
        label: nextCalculated.label,
        provenance: nextCalculated.provenance,
        calculatedByEngine: true,
      };
      localStorage.setItem("astro-profile", JSON.stringify(toStore));
      window.dispatchEvent(new Event("astro-profile-updated"));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not calculate Kundli.");
    } finally {
      setCalculating(false);
    }
  };

  useEffect(() => {
    // If stored profile has birth inputs but no calculated rashi, leave calculated empty (do not invent).
  }, []);

  const dashaLabel = calculated.dasha?.mahadasha
    ? `${calculated.dasha.mahadasha}${calculated.dasha.antardasha ? ` / ${calculated.dasha.antardasha}` : ""}`
    : "";

  return (
    <AppShell activePath="/profile" pageEyebrow="My Kundli">
      <section className="page-intro compact">
        <div>
          <p className="eyebrow coral">PERSONALIZED ASTRO LENS · जन्म कुंडली</p>
          <p className="vedic-kicker">जन्म · राशि · नक्षत्र · ग्रह दशा <span /> JANMA · RĀŚI · NAKṢATRA · DASHA</p>
          <h1>Make your market<br /><em>personal.</em></h1>
          <p className="lede">
            Enter birth date, time, and place. The deterministic astro engine calculates Rashi, Nakshatra, Lagna, Dasha, and life path.
            Calculated fields cannot be edited manually.
          </p>
        </div>
        <div className="privacy-note">
          <LockKeyhole size={15} />
          <span>Private by design<br /><small>Your birth details stay on this surface.</small></span>
        </div>
      </section>
      <section className="profile-layout">
        <div className="panel profile-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">BIRTH PROFILE · जन्म विवरण</p>
              <h2>My Kundli inputs</h2>
            </div>
            <span className="section-meta"><ShieldCheck size={15} /> Personal layer</span>
          </div>
          <div className="form-grid">
            <label>
              Birth date
              <input
                value={inputs.birthDate}
                onChange={(event) => updateInput("birthDate", event.target.value)}
                placeholder="1999-05-12"
              />
            </label>
            <label>
              Birth time
              <input
                value={inputs.birthTime}
                onChange={(event) => updateInput("birthTime", event.target.value)}
                placeholder="07:42"
              />
            </label>
            <label className="span-two">
              Birth place
              <input
                value={inputs.place}
                onChange={(event) => updateInput("place", event.target.value)}
                placeholder="City, country (e.g. Chandigarh, India)"
              />
            </label>
            <label>
              Name (optional, numerology)
              <input
                value={inputs.name ?? ""}
                onChange={(event) => updateInput("name", event.target.value)}
                placeholder="Optional"
              />
            </label>
            <label>
              Numerology system
              <select
                value={inputs.numerologySystem}
                onChange={(event) => updateInput("numerologySystem", event.target.value)}
              >
                <option>Pythagorean</option>
                <option>Chaldean</option>
              </select>
            </label>
          </div>

          <div className="panel-head" style={{ marginTop: 18 }}>
            <div>
              <p className="eyebrow">CALCULATED BY ASTRO ENGINE</p>
              <h2>Kundli facts (read-only)</h2>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Rashi
              <input value={calculated.rashi || "—"} readOnly disabled />
            </label>
            <label>
              Nakshatra
              <input
                value={
                  calculated.nakshatra
                    ? `${calculated.nakshatra}${calculated.nakshatra_pada ? ` (Pada ${calculated.nakshatra_pada})` : ""}`
                    : "—"
                }
                readOnly
                disabled
              />
            </label>
            <label>
              Lagna
              <input value={calculated.lagna?.sign ?? "—"} readOnly disabled />
            </label>
            <label>
              Grah dasha
              <input value={dashaLabel || "—"} readOnly disabled />
            </label>
            <label>
              Life path number
              <input value={calculated.life_path != null ? String(calculated.life_path) : "—"} readOnly disabled />
            </label>
          </div>

          {error && (
            <p style={{ color: "#c45c5c", fontSize: 12, marginTop: 10 }}>{error}</p>
          )}
          <div className="form-footer">
            <p>
              <LockKeyhole size={13} /> Calculated values come from Swiss Ephemeris via the research engine. They cannot be fabricated in the form.
            </p>
            <button className="primary-button" type="button" onClick={() => void calculateAndSave()} disabled={calculating}>
              {calculating ? (
                <><LoaderCircle size={15} className="spin" /> Calculating…</>
              ) : saved ? (
                <><Check size={15} /> Saved</>
              ) : (
                <><Save size={15} /> Calculate &amp; save</>
              )}
            </button>
          </div>
        </div>
        <aside className="panel alignment-preview">
          <div className="preview-orbit">
            <div className="orbit-ring ring-one" />
            <div className="orbit-ring ring-two" />
            <div className="orbit-core"><Sparkles size={22} /></div>
          </div>
          <p className="eyebrow coral">KUNDLI CONNECTION</p>
          <h2>
            {calculated.rashi ? `${calculated.rashi} lens` : "Awaiting calculation"}
            {calculated.life_path != null ? ` · ${calculated.numerology?.system ?? inputs.numerologySystem} ${calculated.life_path}` : ""}
          </h2>
          <p>
            Your profile becomes a consistent personal layer across every stock comparison—never a standalone buy or sell instruction.
          </p>
          <div className="preview-flow">
            <span>User profile</span>
            <ChevronRight size={14} />
            <span>Live quote</span>
            <ChevronRight size={14} />
            <strong>Alignment signal</strong>
          </div>
          <div className="belief-box">
            <Sparkles size={14} />
            <span>Astrology and numerology are belief-based simulations, not scientifically validated market predictors.</span>
          </div>
          <Link href="/compare" className="text-link">Compare live stocks <ArrowUpRight size={14} /></Link>
        </aside>
      </section>
    </AppShell>
  );
}
