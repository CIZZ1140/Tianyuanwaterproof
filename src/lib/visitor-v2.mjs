import { isIP } from "node:net";
export function ipFrom(headers) {
  const value = headers.get("x-vercel-forwarded-for")?.split(",")[0].trim();
  return value && isIP(value) ? value : null;
}
export function detect(ua) {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox|FxiOS/.test(ua)
      ? "Firefox"
      : /Chrome|CriOS/.test(ua)
        ? "Chrome"
        : /Safari/.test(ua)
          ? "Safari"
          : "";
  const suspect =
    /bot\b|crawler|spider|headless|python-requests|curl\/|puppeteer|playwright|GPTBot|facebookexternalhit|slurp/i.test(
      ua,
    );
  return { browser, suspect };
}
export function metrics({ seconds, depth }) {
  return Number.isInteger(seconds) &&
    seconds >= 0 &&
    seconds <= 86400 &&
    Number.isInteger(depth) &&
    depth >= 0 &&
    depth <= 100
    ? [seconds, depth]
    : null;
}
export function activity({ suspect, burst, seconds, clicks }) {
  if (suspect || burst) return 1;
  return seconds >= 10 || clicks > 0 ? 0 : 5;
}
