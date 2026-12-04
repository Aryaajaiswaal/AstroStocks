import { AlertCircle, ArrowLeft } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  return <main className="error-screen"><div className="error-card"><div className="error-icon"><AlertCircle size={28} /></div><p className="eyebrow gold">ASTROSTOCKS · 404</p><h1>This path is outside the chart.</h1><p>The page you requested is not part of the current research workspace.</p><Link href="/" className="outline-link"><ArrowLeft size={14} /> Back to overview</Link></div></main>;
}
