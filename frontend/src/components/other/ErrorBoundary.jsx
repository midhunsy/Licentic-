import { Component } from "react";

// Keeps one broken screen from blanking the whole dashboard
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Screen crashed", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const isChunkError = /Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(String(this.state.error?.message));
    return (
      <div className="p-10 max-w-lg mx-auto text-center space-y-3">
        <h1 className="text-xl font-semibold text-gray-900">{isChunkError ? "A new version is available" : "Something went wrong on this page"}</h1>
        <p className="text-sm text-gray-500">
          {isChunkError ? "Reload to get the latest version of the dashboard." : "Reload the page. If it keeps happening, contact support and mention what you were doing."}
        </p>
        <button className="px-4 py-2 rounded-md bg-gray-900 text-white text-sm" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
