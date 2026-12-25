import { Component, type ErrorInfo, type ReactNode } from "react";
import { useSensorStore } from "@/store/sensorStore";
import { Button } from "@/components/ui/button";

interface Props {
  label: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Isolates rendering failures inside an individual chart so one broken graph
 * never crashes the rest of the live monitoring dashboard.
 */
export class ChartErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || "Chart rendering error",
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    useSensorStore
      .getState()
      .recordError(
        "GRAPH_RENDER_ERROR",
        `${this.props.label} chart error: ${error.message} (${info.componentStack?.split("\n")[1]?.trim() ?? "render"})`,
        true,
      );
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-2 rounded-xl border border-status-critical-border bg-status-critical-bg p-6 text-center"
        >
          <p className="text-xs font-semibold text-status-critical">
            {this.props.label} graph encountered a rendering error
          </p>
          <p className="text-[11px] font-mono text-muted-foreground max-w-md break-words">
            {this.state.errorMessage}
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-1 rounded-xl text-xs"
            onClick={() => this.setState({ hasError: false, errorMessage: null })}
          >
            Retry Chart
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
