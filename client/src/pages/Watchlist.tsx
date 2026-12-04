import { useEffect, useMemo, useState } from "react";
import { Search, Star, Trash2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import { MARKET_SYMBOLS, type MarketSymbol } from "@shared/market";
import { readWatchlist, saveWatchlist } from "@/lib/watchlist";

export default function Watchlist() {
  const [symbols, setSymbols] = useState<MarketSymbol[]>(readWatchlist);
  const [search, setSearch] = useState("");
  const available = useMemo(() => MARKET_SYMBOLS.filter((item) => !symbols.includes(item.symbol) && `${item.symbol} ${item.company} ${item.sector}`.toLowerCase().includes(search.trim().toLowerCase())), [search, symbols]);
  useEffect(() => {
    const sync = () => setSymbols(readWatchlist());
    window.addEventListener("astro-watchlist-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("astro-watchlist-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = (next: string[]) => setSymbols(saveWatchlist(next));

  return <AppShell activePath="/watchlist" pageEyebrow="Saved symbols">
    <section className="terminal-page-heading">
      <div><p className="page-kicker"><Star size={13} /> YOUR RESEARCH UNIVERSE</p><h1>Watchlist</h1><p className="page-lede">Manage supported NSE stocks for your dashboard and agent research. This list is stored only in this browser.</p></div>
      <div className="research-basket"><span>TRACKING</span><strong>{symbols.length} / {MARKET_SYMBOLS.length} symbols</strong></div>
    </section>
    <label className="watchlist-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search supported NSE stocks…" aria-label="Search stocks to add" /></label>
    <div className="watchlist-layout">
      <section className="watchlist-panel"><div className="watchlist-panel-title"><h2>Tracked stocks</h2><span>Local browser storage</span></div>
        {symbols.length ? <div className="watchlist-list">{symbols.map((symbol) => {
          const item = MARKET_SYMBOLS.find((entry) => entry.symbol === symbol);
          if (!item) return null;
          return <div className="watchlist-row" key={symbol}><span className="watchlist-symbol">{item.symbol}</span><span className="watchlist-company"><b>{item.company}</b><small>{item.sector} · NSE</small></span><button type="button" className="watchlist-remove" onClick={() => update(symbols.filter((value) => value !== symbol))} aria-label={`Remove ${item.symbol}`}><Trash2 size={15} /> Remove</button></div>;
        })}</div> : <p className="watchlist-empty">No symbols tracked. Add one from the supported stock list.</p>}
      </section>
      <section className="watchlist-panel"><div className="watchlist-panel-title"><h2>Supported stocks</h2><span>Market data availability varies</span></div>
        {available.length ? <div className="watchlist-list">{available.map((item) => <div className="watchlist-row" key={item.symbol}><span className="watchlist-symbol">{item.symbol}</span><span className="watchlist-company"><b>{item.company}</b><small>{item.sector} · NSE</small></span><button type="button" className="watchlist-add" onClick={() => update([...symbols, item.symbol])} aria-label={`Add ${item.symbol}`}><Star size={14} /> Add</button></div>)}</div> : <p className="watchlist-empty">{search ? "No matching supported stocks." : "All supported stocks are already on your watchlist."}</p>}
      </section>
    </div>
  </AppShell>;
}
