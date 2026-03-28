import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 border border-destructive/50 rounded-lg bg-destructive/5">
          <h3 className="text-lg font-semibold text-destructive mb-2">渲染错误</h3>
          <pre className="text-sm text-destructive/80 whitespace-pre-wrap break-all">
            {this.state.error?.message}
          </pre>
          <pre className="text-xs text-muted-foreground mt-2 whitespace-pre-wrap break-all">
            {this.state.error?.stack}
          </pre>
          <button
            className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            onClick={() => this.setState({ hasError: false, error: null })}
          >
            重试
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
