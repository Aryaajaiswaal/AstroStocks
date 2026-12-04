export interface NewsItem {
  title: string;
  publisher: string;
  url: string;
  publishedAt: string;
  sourceUrl: string | null;
}

export interface NewsSentimentResponse {
  symbol: string;
  signal: {
    label: "positive" | "mixed" | "negative" | "no_signal";
    score: number | null;
    confidence: number;
    itemCount: number;
    evidence: string[];
    limitations: string[];
    calculationVersion: string;
    dataTimestamp: string;
  };
  items: NewsItem[];
  provenance: {
    source: string;
    query: string;
    fetchedAt: string;
    calculationVersion: string;
  };
}
