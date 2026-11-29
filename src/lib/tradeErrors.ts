/**
 * Maps raw trading-service failures to plain language for the app UI.
 *
 * Rule (CEO, 2026-10-22): the app never shows a raw browser/system/API
 * response. Every failure says what happened and what to do next, and
 * never leaks the underlying error text.
 */
export function friendlyTradeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const msg = raw.toLowerCase();

  if (
    msg.includes("no linked alpaca account") ||
    msg.includes("not linked") ||
    msg.includes("account not found") ||
    msg.includes("no alpaca account")
  ) {
    return "Your Alpaca sandbox account isn't linked yet, so this order can't be placed. Complete your account setup first, then try again.";
  }
  if (msg.includes("insufficient") || msg.includes("buying power") || msg.includes("not enough")) {
    return "You don't have enough available cash for this order. Lower the amount or add funds, then try again.";
  }
  if (msg.includes("no live alpaca quote") || msg.includes("quote") && msg.includes("unavailable")) {
    return "We couldn't get a live price to size this order, so nothing was placed. Wait a moment and try again.";
  }
  if (msg.includes("market") && (msg.includes("closed") || msg.includes("not open"))) {
    return "The market is closed right now, so this order wasn't placed. Try again when the market opens.";
  }
  if (msg.includes("closed") && msg.includes("luse")) {
    return "The LuSE market is closed right now (it trades 10:00–15:00 CAT, Monday to Friday), so this order wasn't placed.";
  }
  if (
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("unreachable") ||
    msg.includes("timeout") ||
    msg.includes("non-2xx") ||
    msg.includes("functions") && msg.includes("error")
  ) {
    return "We couldn't reach the trading service, so your order wasn't placed and nothing was bought or sold. Check your connection and try again.";
  }
  if (msg.includes("unauthor") || msg.includes("sign in") || msg.includes("session")) {
    return "Your session has expired, so this order wasn't placed. Sign in again and retry.";
  }
  if (msg.includes("reject") || msg.includes("invalid") || msg.includes("not tradable") || msg.includes("halted")) {
    return "The exchange didn't accept this order. Check the amount and try again — if it keeps happening, the asset may be halted or not tradable right now.";
  }
  return "Your order wasn't placed and nothing was bought or sold. Please try again in a moment.";
}
