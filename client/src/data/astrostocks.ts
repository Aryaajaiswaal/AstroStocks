/**
 * DEMO-only birth profile placeholders.
 * These values must NEVER be treated as a real calculated Kundli.
 * Real Rashi / Nakshatra / Dasha / Life Path come exclusively from the
 * deterministic Python research engine (POST /v1/kundli or /v1/alignment).
 */
export const demoProfile = {
  birthDate: "1999-05-12",
  birthTime: "07:42",
  place: "Chandigarh, India",
  /** DEMO placeholder — not engine-calculated */
  rashi: "",
  /** DEMO placeholder — not engine-calculated */
  nakshatra: "",
  /** DEMO placeholder — not engine-calculated */
  dasha: "",
  /** DEMO placeholder — not engine-calculated */
  lifePath: "",
  numerologySystem: "Pythagorean",
  /** Explicit marker so UI never presents this as a real Kundli */
  _demo: true as const,
};

/**
 * @deprecated Fake heuristic. Do not use for real Personal Astro Alignment.
 * Real alignment is produced by the Python research engine.
 * Kept only so accidental imports fail loudly in reviews; returns a DEMO label.
 */
export function calculateAstroSignal(
  _quote: { symbol: string; sector: string; changePercent: number },
  _rashi?: string,
  _lifePath?: string,
  _dasha?: string,
) {
  return {
    label: "DEMO ONLY — not a real alignment signal",
    score: 0,
    element: "unknown",
    planet: "unknown",
    summary: "This heuristic has been retired. Personal alignment comes from the deterministic research engine.",
    disclaimer: "Belief-based Vedic simulation. Not scientifically validated or financial advice. DEMO path only.",
    demo: true as const,
  };
}
