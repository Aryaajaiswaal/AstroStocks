import { useEffect, useRef, useState } from "react";
import { Bot, CheckCircle2, ChevronRight, LoaderCircle, Send, ShieldAlert, Sparkles, Wrench } from "lucide-react";

interface AgentPanelProps { symbols: string[]; initialPrompt?: string; historyKey?: string; }
interface AgentAnswer {
  headline: string;
  answer: string;
  stance: string;
  confidence: number;
  watchlist: Array<{ symbol: string; signal: string; reason: string }>;
  nextSteps: string[];
  caveats: string[];
}
interface AgentLens { symbol: string; lens: string; direction: string | null; score: number | null; confidence: number | null; }
interface AgentResult {
  status: "complete" | "degraded";
  reason?: string;
  detail?: string;
  engineResultsAvailable: boolean;
  answer?: AgentAnswer;
  plan?: { task: string; horizon: string; symbols: string[]; useKundli: boolean };
  structuredResearch?: Array<{ symbol: string; lensSummary: AgentLens[]; availableEvidence: string[] }>;
  lensSummary?: AgentLens[];
  toolTrace?: Array<{ tool: string; status: string; detail: string }>;
  generatedAt?: string;
  providerStatus?: number;
}
interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  result?: AgentResult;
}

const quickPrompts = ["Which of these deserves research attention?", "Compare momentum and risk across my basket."];
const CHAT_STORAGE_KEY = "astro-agent-chat-v1";

function readSavedMessages(storageKey = CHAT_STORAGE_KEY): ChatEntry[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  try {
    const saved: unknown = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    return saved.filter((entry): entry is ChatEntry =>
      Boolean(entry)
      && typeof entry === "object"
      && "id" in entry && typeof entry.id === "string"
      && "role" in entry && (entry.role === "user" || entry.role === "assistant")
      && "content" in entry && typeof entry.content === "string",
    ).slice(-16);
  } catch (cause) {
    console.error("Could not read the saved research conversation.", cause);
    return [];
  }
}

export default function AgentPanel({ symbols, initialPrompt, historyKey = CHAT_STORAGE_KEY }: AgentPanelProps) {
  const [prompt, setPrompt] = useState(initialPrompt ?? quickPrompts[0]);
  const [messages, setMessages] = useState<ChatEntry[]>(() => readSavedMessages(historyKey));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<Record<string, string>>({ numerologySystem: "Pythagorean" });
  const symbolKey = symbols.join(",");
  const hasCalculatedProfile = profile.calculatedByEngine === "true" && Boolean(profile.rashi && profile.birthDate && profile.birthTime && profile.place);
  const requestController = useRef<AbortController | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("astro-profile");
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Record<string, unknown>;
        const text = (key: string) => typeof parsed[key] === "string" ? parsed[key] as string : "";
        setProfile({
          birthDate: text("birthDate"),
          birthTime: text("birthTime"),
          place: text("place"),
          rashi: text("rashi"),
          nakshatra: text("nakshatra"),
          dasha: parsed.dasha && typeof parsed.dasha === "object" && "mahadasha" in parsed.dasha && typeof parsed.dasha.mahadasha === "string" ? parsed.dasha.mahadasha : "",
          lifePath: text("lifePath"),
          numerologySystem: text("numerologySystem") || "Pythagorean",
          calculatedByEngine: parsed.calculatedByEngine === true ? "true" : "",
        });
      } catch {
        setError("Saved Kundli profile could not be read. Set it up again in My Kundli to include a personal lens.");
      }
    }
  }, []);

  useEffect(() => {
    requestController.current?.abort();
    setError("");
    return () => requestController.current?.abort();
  }, [symbolKey]);

  useEffect(() => {
    localStorage.setItem(historyKey, JSON.stringify(messages.slice(-16)));
  }, [messages, historyKey]);

  const runAgent = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const currentPrompt = prompt.trim();
    if (currentPrompt.length < 3 || running || symbols.length === 0) return;
    setRunning(true);
    setError("");
    const controller = new AbortController();
    requestController.current = controller;
    try {
      const conversation = messages.slice(-16).map(({ role, content }) => ({ role, content }));
      const response = await fetch("/api/agent/research", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ prompt: currentPrompt, symbols, profile, conversation }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const payload = await response.json() as AgentResult & { error?: string };
      if (!response.ok && payload.status !== "degraded") throw new Error(payload.error ?? "Agent run failed.");
      if (payload.status !== "complete" && payload.status !== "degraded") throw new Error(payload.error ?? "The research service returned an invalid response.");
      const answerText = payload.answer?.answer
        ?? (payload.engineResultsAvailable
          ? "AI synthesis is unavailable, but deterministic backend research completed. Review the returned lenses and evidence before drawing conclusions."
          : "The research run did not return usable backend evidence.");
      const now = Date.now();
      setMessages((current): ChatEntry[] => [
        ...current,
        { id: `${now}-user`, role: "user" as const, content: currentPrompt },
        { id: `${now}-assistant`, role: "assistant" as const, content: answerText, result: payload },
      ].slice(-16));
      setPrompt("");
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Agent run failed.");
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        setRunning(false);
      }
    }
  };

  return (
    <section className="agent-panel">
      <div className="agent-panel-head">
        <div className="agent-identity">
          <span className="agent-avatar"><Bot size={18} /></span>
          <div><p className="eyebrow teal">ASTROSTOCKS AGENT · एजेंट</p><h2>Ask the market to explain itself.</h2></div>
        </div>
        <div className="agent-runbook"><span><Wrench size={12} /> Plan</span><ChevronRight size={12} /><span><Sparkles size={12} /> Execute</span><ChevronRight size={12} /><span><CheckCircle2 size={12} /> Synthesize</span></div>
      </div>
      <form className="agent-form" onSubmit={runAgent}>
        <div className="agent-input-wrap">
          <Sparkles size={16} />
          <input value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Ask about your selected stocks…" aria-label="Ask AstroStocks Agent" />
          <button type="submit" disabled={running || prompt.trim().length < 3 || symbols.length === 0} aria-label="Send research question">
            {running ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}
          </button>
        </div>
        {!messages.length && <div className="agent-quick-prompts">{[...quickPrompts, ...(hasCalculatedProfile ? ["How does my Kundli lens change this comparison?"] : [])].map((item) => <button type="button" key={item} onClick={() => setPrompt(item)}>{item}</button>)}</div>}
      </form>
      {error && <div className="agent-error"><ShieldAlert size={14} />{error}</div>}
      {running && <div className="agent-thinking" role="status" aria-live="polite"><span className="thinking-orb"><Sparkles size={15} /></span><span><strong>Research request in progress</strong><small>Waiting for the research service to return its completed and unavailable evidence states.</small></span><i /><i /><i /></div>}
      {messages.length > 0 && (
        <div className="agent-conversation" aria-live="polite" aria-label="Research conversation">
          {messages.map((message) => message.role === "user"
            ? <p className="agent-user-message" key={message.id}>{message.content}</p>
            : <div className="agent-result" key={message.id}>
              <div className="agent-result-top">
                <div>
                  <p className={`eyebrow ${message.result?.status === "degraded" ? "coral" : "teal"}`}>
                    {message.result?.status === "degraded" ? "BACKEND RESEARCH · AI SYNTHESIS UNAVAILABLE" : `AGENT RUN · ${message.result?.generatedAt ? new Date(message.result.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "COMPLETE"}`}
                  </p>
                  <h3>{message.result?.answer?.headline ?? message.result?.reason ?? "Backend research available"}</h3>
                </div>
                {message.result?.answer && <span className={`agent-stance ${message.result.answer.stance}`}>{message.result.answer.stance} · {(message.result.answer.confidence * 100).toFixed(0)}% engine conf.</span>}
              </div>
              <p className="agent-answer">{message.content}</p>
              {message.result?.status === "degraded" && message.result.detail && <p className="agent-degraded-detail">{message.result.detail}</p>}
              {message.result?.toolTrace && <div className="agent-tools">{message.result.toolTrace.map((tool) => <span key={tool.tool} className={tool.status}><CheckCircle2 size={12} />{tool.tool.replaceAll("_", " ")}<small>{tool.status}</small></span>)}</div>}
              {message.result?.lensSummary && <div className="agent-lenses">{message.result.lensSummary.map((lens) => <div key={`${lens.symbol}-${lens.lens}`}><span>{lens.symbol} · {lens.lens.replaceAll("_", " ")}</span><strong>{lens.score == null ? "Unavailable" : `${lens.score >= 0 ? "+" : ""}${lens.score.toFixed(2)}`}</strong></div>)}</div>}
              {message.result?.answer?.watchlist.length ? <div className="agent-watchlist">{message.result.answer.watchlist.map((item) => <div key={item.symbol}><strong>{item.symbol}</strong><span>{item.signal}</span><p>{item.reason}</p></div>)}</div> : null}
              {message.result?.answer && <div className="agent-next">
                <div><b>Next research steps</b>{message.result.answer.nextSteps.map((step) => <span key={step}><ChevronRight size={12} />{step}</span>)}</div>
                <div><b>Guardrails</b>{message.result.answer.caveats.slice(0, 2).map((caveat) => <span key={caveat}><ShieldAlert size={12} />{caveat}</span>)}</div>
              </div>}
            </div>
          )}
        </div>
      )}
      <p className="agent-footnote">The agent can research and explain, but it cannot place orders. Market evidence is kept separate from the belief-based Vedic lens{hasCalculatedProfile ? " calculated from your saved Kundli" : " (available after a Kundli calculation)"}.</p>
    </section>
  );
}
