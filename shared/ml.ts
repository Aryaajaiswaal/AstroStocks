export interface MLSignal {
  direction: "positive" | "neutral" | "negative" | "insufficient_evidence";
  probability_up: number | null;
  expected_return_proxy: number | null;
  confidence: number;
  horizon: string;
  model: string;
  calculation_version: string;
  training_points: number;
  validation_points: number;
  validation_accuracy: number | null;
  validation_brier_score: number | null;
  benchmark_accuracy: number | null;
  benchmark_brier_score: number | null;
  beats_benchmark: boolean | null;
  features: Record<string, number | null>;
  evidence: string[];
  limitations: string[];
  data_timestamp: string | null;
}

export interface MLResponse {
  symbol: string;
  signal: MLSignal;
  provenance: {
    source: string;
    calculation_version: string;
    data_timestamp: string | null;
    input_window: string;
  };
}
