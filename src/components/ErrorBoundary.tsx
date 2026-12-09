"use client";

import { Component, type ReactNode } from "react";
import { diagnosticsReport, logError } from "@/lib/diagnostics";

interface Props {
  /** what this section is called in the message */
  label: string;
  /** optional: put the project back to its last autosave before retrying */
  onRecover?: () => Promise<void> | void;
  children: ReactNode;
}
interface State {
  error: Error | null;
  copied: boolean;
  recovering: boolean;
}

/** A crash in one section shows a message and a way back, instead of blanking the whole editor. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, copied: false, recovering: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error) {
    logError(`boundary:${this.props.label}`, error);
  }

  private retry = () => this.setState({ error: null, copied: false });

  private recover = async () => {
    this.setState({ recovering: true });
    try {
      await this.props.onRecover?.();
    } finally {
      this.setState({ error: null, recovering: false, copied: false });
    }
  };

  private copy = async () => {
    try {
      await navigator.clipboard.writeText(diagnosticsReport({ section: this.props.label }));
      this.setState({ copied: true });
    } catch {
      /* clipboard blocked */
    }
  };

  render() {
    if (!this.state.error) return this.props.children;
    const btn = "min-h-10 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-50 sm:min-h-0";
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-red-400/40 bg-red-400/10 p-4">
        <p className="text-sm font-semibold">Something went wrong in {this.props.label}.</p>
        <p className="text-sm text-mute">Your project is safe: it's autosaved. {this.state.error.message}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={this.retry}>
            Try again
          </button>
          {this.props.onRecover && (
            <button type="button" className={btn} onClick={() => void this.recover()} disabled={this.state.recovering}>
              {this.state.recovering ? "Restoring…" : "Restore last autosave"}
            </button>
          )}
          <button type="button" className={btn} onClick={() => void this.copy()}>
            {this.state.copied ? "Copied" : "Copy details"}
          </button>
        </div>
      </div>
    );
  }
}
