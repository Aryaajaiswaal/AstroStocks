export const MARKET_SYMBOLS = [
  { symbol: "INFY", yahooSymbol: "INFY.NS", company: "Infosys Limited", sector: "IT Services" },
  { symbol: "RELIANCE", yahooSymbol: "RELIANCE.NS", company: "Reliance Industries", sector: "Diversified" },
  { symbol: "TCS", yahooSymbol: "TCS.NS", company: "Tata Consultancy Services", sector: "IT Services" },
  { symbol: "HDFCBANK", yahooSymbol: "HDFCBANK.NS", company: "HDFC Bank", sector: "Banking" },
  { symbol: "ICICIBANK", yahooSymbol: "ICICIBANK.NS", company: "ICICI Bank", sector: "Banking" },
  { symbol: "SBIN", yahooSymbol: "SBIN.NS", company: "State Bank of India", sector: "Banking" },
  { symbol: "ITC", yahooSymbol: "ITC.NS", company: "ITC Limited", sector: "FMCG" },
  { symbol: "LT", yahooSymbol: "LT.NS", company: "Larsen & Toubro", sector: "Engineering" },
] as const;

export type MarketSymbol = (typeof MARKET_SYMBOLS)[number]["symbol"];
export type MarketDirectoryItem = (typeof MARKET_SYMBOLS)[number];

export interface MarketCandle { time: number; open: number; high: number; low: number; close: number; volume: number; }
export interface MarketQuote {
  symbol: MarketSymbol;
  yahooSymbol: string;
  company: string;
  sector: string;
  currency: string;
  exchange: string;
  price: number;
  change: number;
  changePercent: number;
  previousClose: number;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketState: string;
  asOf: string;
  candles: MarketCandle[];
}
