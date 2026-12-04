import { Link } from "wouter";
import { Activity, ArrowUpRight, Compass, History, House, MessageCircle, Orbit, Search, Sparkles, Star, Sun } from "lucide-react";
import type { ReactNode } from "react";

interface AppShellProps { children: ReactNode; activePath: string; pageEyebrow?: string; }

export default function AppShell({ children, activePath, pageEyebrow = "Live comparison" }: AppShellProps) {
  return <div className="app-shell">
    <aside className="workspace-app-sidebar">
      <Link href="/" className="workspace-brand"><span className="workspace-brand-mark"><Orbit size={31} strokeWidth={1.25} /></span><strong>AstroStocks</strong><small>Decode Markets<br />with the Stars ✦</small></Link>
      <nav aria-label="Main navigation">
        <Link href="/" className={activePath === "/" ? "is-active" : ""} aria-current={activePath === "/" ? "page" : undefined}><House size={19} /><span>Dashboard</span></Link>
        <Link href="/markets" className={activePath === "/markets" ? "is-active" : ""} aria-current={activePath === "/markets" ? "page" : undefined}><Compass size={19} /><span>Explore</span></Link>
        <Link href="/astro-insights" className={activePath === "/astro-insights" ? "is-active" : ""} aria-current={activePath === "/astro-insights" ? "page" : undefined}><Sparkles size={19} /><span>Astro Insights</span></Link>
        <Link href="/kundli" className={activePath === "/kundli" ? "is-active" : ""} aria-current={activePath === "/kundli" ? "page" : undefined}><Orbit size={19} /><span>My Kundli</span></Link>
        <Link href="/insights" className={activePath === "/insights" ? "is-active" : ""} aria-current={activePath === "/insights" ? "page" : undefined}><MessageCircle size={19} /><span>AI Insights</span></Link>
        <Link href="/watchlist" className={activePath === "/watchlist" ? "is-active" : ""} aria-current={activePath === "/watchlist" ? "page" : undefined}><Star size={19} /><span>Watchlist</span></Link>
        <span className="workspace-sidebar-disabled" title="History is not available yet"><History size={19} /><span>History</span></span>
      </nav>
      <div className="workspace-sidebar-bottom">
        <Link href="/kundli" className="workspace-cosmic-card"><Sun size={21} /><span>Explore your cosmic influence on markets</span><b>View your Kundli <ArrowUpRight size={13} /></b></Link>
        <Link href="/kundli" className="workspace-profile-link"><span className="workspace-profile-avatar"><Orbit size={16} /></span><span>My Kundli<small>View your birth chart</small></span><ArrowUpRight size={14} /></Link>
      </div>
    </aside>
    <main className="main-content">
      <header className="workspace-header"><div className="workspace-top-search"><Search size={18} /><Link href="/markets">Search any NSE stock… (e.g. RELIANCE, TCS, INFY)</Link></div><span className="product-breadcrumb">{pageEyebrow}</span><Link className="workspace-upgrade" href="/kundli">Vedic setup <ArrowUpRight size={13} /></Link><Link className="workspace-header-action" href="/watchlist" aria-label="Open watchlist"><Star size={20} /></Link></header>
      <div className="content-wrap">{children}</div>
      <footer className="product-footer"><Activity size={15} /><span>Market data may be delayed. Astrology is a belief-based lens, not investment advice.</span></footer>
    </main>
  </div>;
}
