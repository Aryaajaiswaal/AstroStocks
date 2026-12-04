export interface AlignmentComponentMap {
  natal_compatibility: number;
  planetary_relationship: number;
  transit_support: number;
  dasha_support: number;
  nakshatra_alignment: number;
  numerology_alignment: number;
}

export interface PersonalAlignmentResult {
  direction: "favourable" | "unfavourable";
  score: number;
  confidence: number;
  favourability: "LOW" | "MODERATE" | "HIGH";
  components: AlignmentComponentMap;
  component_availability: Record<keyof AlignmentComponentMap, boolean>;
  weights: AlignmentComponentMap;
  supporting_factors: string[];
  conflicting_factors: string[];
  limitations: string[];
  method: string;
  ruleset_version: string;
  numerology_version: string;
}

export interface PersonalAlignmentResponse {
  symbol: string;
  personal_alignment: PersonalAlignmentResult;
  user_profile: {
    rashi: string;
    nakshatra: string;
    nakshatra_pada: number;
    lagna: { longitude: number; sign: string; degree: number } | null;
    dasha: { system: string; mahadasha: string; antardasha: string };
    numerology: { life_path: number; birth_day: number; input: string; system: "Pythagorean" | "Chaldean"; ruleset_version: string; expression?: number };
  };
  stock_profile: {
    ticker: string;
    company: string;
    sector: string;
    reference_date: string;
    reference_type: string;
    reference_precision: string;
    reference_time?: string | null;
    chart_reference_time?: string;
    confidence: number;
    numerology: Record<string, unknown>;
    source: string;
  };
  provenance: {
    signal_id: string;
    source: string;
    calculation_version: string;
    ruleset_version: string;
    numerology_version: string;
    ephemeris_version: string;
    calculation_timestamp: string;
    data_timestamp: string;
    timezone: string;
    location: { place: string; latitude: number; longitude: number };
    input_precision: { birth_time: string; stock_reference: string };
    confidence: number;
  };
}
