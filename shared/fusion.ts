export type FusionDirection = "positive" | "neutral" | "negative" | "insufficient_evidence";

export interface FusionContribution {
  key: "market" | "technical" | "ml" | "news";
  label: string;
  score: number | null;
  weight: number;
  contribution: number;
  confidence: number;
  available: boolean;
  basis: "empirical";
}

export interface FusionLens {
  key: string;
  label: string;
  direction: string;
  score: number | null;
  confidence: number;
  timeframe: string;
  available: boolean;
  basis: "empirical" | "belief_based";
}

export interface FusionConsensus {
  direction: string;
  summary: string;
  favourable: number;
  unfavourable: number;
  neutral: number;
  available: number;
  dispersion: number | null;
}

export interface FusionResponse {
  symbol: string;
  quantitative: {
    score: number | null;
    direction: FusionDirection;
    confidence: number;
    contributions: FusionContribution[];
    availableCount: number;
    calculationVersion: string;
    limitations: string[];
  };
  personalizedOverlay: {
    score: number | null;
    direction: string;
    confidence: number;
    available: boolean;
    basis: "belief_based";
    limitations: string[];
  };
  lenses?: FusionLens[];
  consensus?: FusionConsensus;
  provenance: {
    dataTimestamp: string;
    components: string[];
  };
}
