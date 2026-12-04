export interface TechnicalSignal {
  score: number;
  direction: "positive" | "neutral" | "negative" | "insufficient_evidence";
  confidence: number;
  timeframe: string;
  timestamp: string;
  indicators: {
    sma_20: number | null;
    ema_12: number | null;
    ema_26: number | null;
    rsi_14: number | null;
    macd: number | null;
    macd_signal: number | null;
    bollinger_upper: number | null;
    bollinger_middle: number | null;
    bollinger_lower: number | null;
    atr_14: number | null;
    volatility_20d: number | null;
    momentum_20d: number | null;
    drawdown_20d: number | null;
    volume_ratio_20d: number | null;
  };
  evidence: string[];
  limitations: string[];
  calculation_version: string;
  data_points: number;
}

export interface TechnicalResponse {
  symbol: string;
  signal: TechnicalSignal;
  provenance: {
    source: string;
    calculation_version: string;
    data_timestamp: string;
    input_window: string;
    confidence: number;
  };
}
