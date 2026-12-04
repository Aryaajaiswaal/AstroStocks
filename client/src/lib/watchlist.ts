import { MARKET_SYMBOLS, type MarketSymbol } from "@shared/market";

const STORAGE_KEY = "astro-watchlist";
export const DEFAULT_WATCHLIST: MarketSymbol[] = ["INFY", "RELIANCE", "TCS"];

export function readWatchlist(): MarketSymbol[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return DEFAULT_WATCHLIST;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!Array.isArray(saved)) return DEFAULT_WATCHLIST;
    const supported = new Set<string>(MARKET_SYMBOLS.map((item) => item.symbol));
    return [...new Set(saved.filter((item): item is MarketSymbol => typeof item === "string" && supported.has(item)))];
  } catch (error) {
    console.error("Could not read the saved watchlist.", error);
    return DEFAULT_WATCHLIST;
  }
}

export function saveWatchlist(symbols: string[]): MarketSymbol[] {
  const supported = new Set<string>(MARKET_SYMBOLS.map((item) => item.symbol));
  const next = [...new Set(symbols.filter((item): item is MarketSymbol => supported.has(item)))];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("astro-watchlist-updated"));
  return next;
}
