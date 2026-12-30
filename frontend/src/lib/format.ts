import { GEN } from "./genlayer";
import type { Source, Status, Troth } from "./genlayer";

export function gen(amount: bigint, digits = 2): string {
  const whole = amount / GEN;
  const frac = Number(amount % GEN) / 1e18;
  return `${(Number(whole) + frac).toLocaleString("en-US", { maximumFractionDigits: digits })} GEN`;
}

export function short(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function span(seconds: number): string {
  const s = Math.max(0, seconds);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} day${d === 1 ? "" : "s"}${h ? ` ${h} h` : ""}`;
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}

export function date(ts: number): string {
  return new Date(ts * 1000).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }) + " UTC";
}

export type Phase = "challenge" | "waiting" | "due" | "resolved";

export function phaseOf(t: Troth, now: number): Phase {
  if (t.status !== "OPEN") return "resolved";
  if (now <= t.cutoff) return "challenge";
  if (now <= t.deadline) return "waiting";
  return "due";
}

export const PHASE_LABEL: Record<Phase, string> = {
  challenge: "Open to challenge", waiting: "Challenges closed", due: "Ready to resolve", resolved: "Resolved",
};

export const OUTCOME: Record<Status, { word: string; tone: string; line: string }> = {
  OPEN: { word: "Open", tone: "open", line: "" },
  KEPT: { word: "Kept", tone: "kept", line: "The promise was kept. The promiser takes the bond back plus every challenge." },
  BROKEN: { word: "Broken", tone: "broken", line: "The promise was broken. Challengers take their stakes back plus the bond." },
  UNVERIFIABLE: { word: "Unverifiable", tone: "unverifiable", line: "The sources could not settle it. Everyone is refunded; the promiser pays a 10% vagueness fee." },
  EXPIRED: { word: "Expired", tone: "expired", line: "No verdict was reached in time. Everyone got their own money back, and the promise counts as neither kept nor broken." },
};

export function sourceLabel(s: Source): string {
  return s.type === "github" ? s.repo : s.url.replace(/^https:\/\//, "");
}

export function sourceHref(s: Source): string {
  return s.type === "github" ? `https://github.com/${s.repo}/releases` : s.url;
}

export function seenLabel(id: string): string {
  return id.startsWith("github:") ? id.slice(7) : id.slice(5).replace(/^https:\/\//, "");
}

export function evidenceHref(id: string): string {
  const m = id.match(/^github:([^#]+)#(release|tag):(.+)$/);
  if (m) return m[2] === "release" ? `https://github.com/${m[1]}/releases/tag/${encodeURIComponent(m[3])}` : `https://github.com/${m[1]}/tree/${encodeURIComponent(m[3])}`;
  return id.replace(/^feed:/, "").replace(/#post:.*$/, "");
}
