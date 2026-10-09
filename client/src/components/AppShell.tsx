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
    <header className="product-header">
      <Link href="/" className="product-brand" aria-label="AstroStocks observatory">
        <span className="product-brand-mark" aria-hidden="true"><Orbit size={20} strokeWidth={1.5} /><CircleDot size={7} className="product-brand-star" /></span>
        <span><strong>ASTRO</strong>STOCKS<small>FINANCIAL OBSERVATORY</small></span>
      </Link>
      <span className="product-breadcrumb"><span>RESEARCH</span><span aria-hidden="true">/</span>{pageEyebrow}</span>
      <nav className="product-nav" aria-label="Primary navigation">
        {navItems.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`product-nav-link ${activePath === href ? "is-active" : ""}`} aria-current={activePath === href ? "page" : undefined}>
          <Icon size={15} strokeWidth={1.6} /><span>{label}</span>
        </Link>)}
      </nav>
    </header>
    <main className="main-content">
      <div className="content-wrap">{children}</div>
      <footer className="product-footer"><Activity size={13} /><span>Market observations can be delayed. Astrology and numerology are belief-based lenses, not validated market predictors.</span><UserRound size={13} /><span>Profile details are saved in this browser and sent to the research service when needed.</span></footer>
    </main>
  </div>;
}
