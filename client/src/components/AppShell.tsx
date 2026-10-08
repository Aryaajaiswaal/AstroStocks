import { Link } from "wouter";
import { Activity, CircleDot, GitCompareArrows, Orbit, UserRound } from "lucide-react";
import type { ReactNode } from "react";

const navItems = [
  { href: "/", label: "Observatory", icon: Orbit },
  { href: "/compare", label: "Compare", icon: GitCompareArrows },
  { href: "/profile", label: "My Kundli", icon: UserRound },
];

interface AppShellProps { children: ReactNode; activePath: string; pageEyebrow?: string; }

export default function AppShell({ children, activePath, pageEyebrow = "Live comparison" }: AppShellProps) {
  return <div className="app-shell">
    <aside className="sidebar">
      <Link href="/" className="brand" aria-label="AstroStocks observatory">
        <span className="brand-mark" aria-hidden="true"><Orbit size={22} strokeWidth={1.6} /><CircleDot size={8} className="brand-star" /></span>
        <span className="brand-copy"><span><strong>Astro</strong>Stocks</span><small>राशि · नक्षत्र · ग्रह</small></span>
      </Link>
      <div className="sidebar-rule" />
      <p className="sidebar-label">Workspace</p>
      <nav className="side-nav" aria-label="Primary navigation">{navItems.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`side-link ${activePath === href ? "is-active" : ""}`}><Icon size={17} strokeWidth={1.7} /><span>{label}</span>{activePath === href && <span className="active-dot" aria-hidden="true" />}</Link>)}</nav>
      <div className="sidebar-bottom"><div className="lab-card"><div className="lab-icon"><Activity size={16} /></div><div><p>Live environment</p><span>Market feed connected</span></div></div><p className="sidebar-footnote">Prices from a live market feed. Astrology is a belief-based layer.</p></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="breadcrumb"><span>AstroStocks</span><span className="breadcrumb-slash">/</span><span>{pageEyebrow}</span></div><div className="topbar-actions"><span className="status-pill live-status"><span className="status-dot" /> Live data</span><Link href="/profile" className="avatar-link" aria-label="Open My Kundli"><UserRound size={17} /></Link></div></header>
      <div className="content-wrap">{children}</div>
    </main>
  </div>;
}
