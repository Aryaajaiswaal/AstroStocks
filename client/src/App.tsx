import { lazy, Suspense } from "react";
import NotFound from "@/pages/NotFound";
import { Redirect, Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import LiveCompare from "./pages/LiveCompare";
import { Profile } from "./pages/Profile";
import Research from "./pages/Research";
import AstroInsights from "./pages/AstroInsights";
import Watchlist from "./pages/Watchlist";
import ObservatoryBackground from "./components/ObservatoryBackground";
import "./pages/observatory.css";

const Observatory = lazy(() => import("./pages/Observatory"));

function Router() {
  return <Suspense fallback={<div className="error-screen">Loading AstroStocks…</div>}><Switch>
    <Route path="/" component={Observatory} />
    <Route path="/markets" component={LiveCompare} />
    <Route path="/astro-insights" component={AstroInsights} />
    <Route path="/compare"><Redirect to="/markets" /></Route>
    <Route path="/insights" component={Research} />
    <Route path="/research"><Redirect to="/insights" /></Route>
    <Route path="/watchlist" component={Watchlist} />
    <Route path="/kundli" component={Profile} />
    <Route path="/profile"><Redirect to="/kundli" /></Route>
    <Route path="/observatory"><Redirect to="/" /></Route>
    <Route component={NotFound} />
  </Switch></Suspense>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ObservatoryBackground />
      <Router />
    </ErrorBoundary>
  );
}
