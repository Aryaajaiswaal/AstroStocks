import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, ReactNode } from "react";

interface Props { children: ReactNode; }
interface State { hasError: boolean; error: Error | null; }

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return <main className="error-screen"><div className="error-card"><div className="error-icon"><AlertTriangle size={28} /></div><p className="eyebrow coral">ASTROSTOCKS · RUNTIME ERROR</p><h1>The chart needs a reset.</h1><p>An unexpected error interrupted this view. Reload the research workspace to continue.</p><details><summary>Technical details</summary><pre>{this.state.error?.stack}</pre></details><button className="primary-button" type="button" onClick={() => window.location.reload()}><RotateCcw size={15} /> Reload workspace</button></div></main>;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
