import { lazy, Suspense } from "react";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import LiveCompare from "./pages/LiveCompare";
import { Profile } from "./pages/Profile";

const Observatory = lazy(() => import("./pages/Observatory"));

function Router() {
  return <Suspense fallback={<div className="error-screen">Entering the observatory…</div>}><Switch><Route path="/" component={Observatory} /><Route path="/compare" component={LiveCompare} /><Route path="/profile" component={Profile} /><Route component={NotFound} /></Switch></Suspense>;
}

export default function App() {
  return <ErrorBoundary><Router /></ErrorBoundary>;
}
