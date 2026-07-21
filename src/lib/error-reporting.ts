// Client-side error reporting hook for the root error boundary.
// Wire this up to whatever error tracker you use (Sentry, etc.) — currently
// just logs to the console so nothing is silently swallowed.
export function reportError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  // Loaders and server fns commonly throw a raw Response; String(it) is the
  // opaque "[object Response]", so pull out the status and URL instead.
  const message =
    error instanceof Response
      ? `Response ${error.status}${error.url ? ` at ${error.url}` : ""}`
      : error instanceof Error
        ? error.message
        : String(error);
  console.error("[error-boundary]", message, { route: window.location.pathname, ...context });
}
