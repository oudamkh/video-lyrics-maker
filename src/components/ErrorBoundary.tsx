"use client";

import { Component, Fragment, type ErrorInfo, type ReactNode } from "react";
import { formatReport, logError } from "@/lib/diagnostics";

interface Props {
  /** what to call this part of the app in the message, e.g. "The timeline" */
  name: string;
  children: ReactNode;
}
interface State {
  error: Error | null;
  attempt: number;
  copied: boolean;
}

/** Stops one broken panel from taking the whole editor down. The project is autosaved, so a retry loses nothing. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, attempt: 0, copied: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logError(this.props.name, error, info.componentStack ?? undefined);
  }

  render() {
    if (!this.state.error) return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-red-400/40 bg-red-400/10 p-4 text-sm">
        <p>
          <span className="font-semibold">{this.props.name} hit a problem</span> and was stopped so the rest of the app
          keeps working. Your project is autosaved.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => this.setState((s) => ({ error: null, attempt: s.attempt + 1, copied: false }))}
            className="rounded-md bg-stage px-3 py-1.5 font-semibold text-ink hover:brightness-110"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(formatReport());
                this.setState({ copied: true });
              } catch {
                /* clipboard blocked */
              }
            }}
            className="rounded-md border border-line px-3 py-1.5 hover:bg-raised"
          >
            {this.state.copied ? "Copied" : "Copy details"}
          </button>
        </div>
      </div>
    );
  }
}
