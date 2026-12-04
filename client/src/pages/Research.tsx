import { useEffect, useState } from "react";
import { Bot, Info } from "lucide-react";
import AppShell from "@/components/AppShell";
import AgentPanel from "@/components/AgentPanel";
import { readWatchlist } from "@/lib/watchlist";
import type { MarketSymbol } from "@shared/market";

export default function Research() {
  const [symbols, setSymbols] = useState<MarketSymbol[]>(readWatchlist);
  useEffect(() => {
    const sync = () => setSymbols(readWatchlist());
    window.addEventListener("astro-watchlist-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("astro-watchlist-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return <AppShell activePath="/insights" pageEyebrow="AI insights">
    <section className="terminal-page-heading">
      <div><p className="page-kicker"><Bot size={13} /> YOUR RESEARCH ASSISTANT</p><h1>AI Insights</h1><p className="page-lede">Ask the agent to explain scores, compare your selected stocks, and describe which one has the strongest Vedic match to your Kundli. It uses current market evidence and keeps astrology separate.</p></div>
      <div className="research-basket"><span>ACTIVE WATCHLIST</span><strong>{symbols.length ? symbols.join(" · ") : "No symbols selected"}</strong></div>
    </section>
    <div className="research-disclosure"><Info size={15} /><span>Answers use available market data and your calculated Kundli when set up. Vedic readings are belief-based and are not proven stock predictions. Conversation history is saved in this browser.</span></div>
    <AgentPanel symbols={symbols} historyKey="astro-ai-insights-chat-v1" initialPrompt="Explain my stock scores in simple English. Compare the selected stocks and say which has the strongest Vedic match to my Kundli." />
  </AppShell>;
}
