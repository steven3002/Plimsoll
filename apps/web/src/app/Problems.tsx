import { ArrowRight, Home, RefreshCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Link } from "react-router-dom";

/** The route 404: a plain page, not a warning, with a way back. */
export function NotFound() {
  return (
    <div className="wrap-page max-w-[720px] py-6 sm:py-12">
      <p className="eyebrow">404</p>
      <h1 className="h-page mt-4">This page doesn't exist.</h1>
      <p className="mt-3 text-[17px] leading-7 text-muted">The link may be old or mistyped. Everything Plimsoll shows starts from the dashboard or a balance check.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        <Link to="/dashboard" className="btn-primary">Go to the dashboard</Link>
        <Link to="/check" className="link inline-flex min-h-[44px] items-center justify-center gap-1">Check my balance <ArrowRight size={16} aria-hidden /></Link>
      </div>
    </div>
  );
}

/** What a crash looks like: plain words and two ways out, never a stack trace. */
export function CrashPage({ inFrame = true }: { inFrame?: boolean }) {
  const body = (
    <div className="mx-auto max-w-[720px] px-4 py-10 sm:px-8 sm:py-16" role="alert">
      <h1 className="h-page">Something went wrong on this page.</h1>
      <p className="mt-3 text-[17px] leading-7 text-muted">Nothing was signed or sent. Reloading usually fixes it; if it doesn't, start again from the home page.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}><RefreshCw size={18} aria-hidden /> Reload</button>
        <a href="/" className="btn-quiet"><Home size={18} aria-hidden /> Go to the home page</a>
      </div>
    </div>
  );
  return inFrame ? body : <div className="min-h-screen bg-ink p-2 sm:p-4"><div className="window">{body}</div></div>;
}

/** Catches a render error below it and shows the crash page; `resetKey` (the route) clears it on navigation. */
export class ErrorBoundary extends Component<{ children: ReactNode; inFrame?: boolean; resetKey?: string }, { failed: boolean; key?: string }> {
  state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: { failed: boolean; key?: string }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // Kept in the browser console only, for whoever debugs it; the page never shows it.
    console.error("Plimsoll page error", error, info.componentStack);
  }

  render() {
    return this.state.failed ? <CrashPage inFrame={this.props.inFrame} /> : this.props.children;
  }
}
