// GenLayer access for Troth (genlayer-js 2.0.0, Consensus v0.6).
//
// - every write carries fees from estimateTransactionFeesForWrite;
// - a transaction counts as done only when isSuccessful(tx): status
//   ACCEPTED/FINALIZED and execution FINISHED_WITH_RETURN;
// - time comes from the contract's get_time() view, never the local clock.

import { createAccount, createClient, encodeExternalMessageFeeParams, generatePrivateKey, isSuccessful } from "genlayer-js";
import { studioDevnet, studionet } from "genlayer-js/chains";

export const CONTRACT = import.meta.env.VITE_TROTH_ADDRESS as `0x${string}`;
export const GEN = 10n ** 18n;
export const NETWORK = (import.meta.env.VITE_TROTH_NETWORK as string) === "studio-dev" ? "studio-dev" : "studionet";
const CHAIN = NETWORK === "studio-dev" ? studioDevnet : studionet;
export const EXPLORER = NETWORK === "studio-dev" ? "https://explorer-studio-dev.genlayer.com" : "https://explorer-studio.genlayer.com";

const BURNER_KEY = "troth.burnerKey";

type Client = ReturnType<typeof createClient>;
export type WalletKind = "metamask" | "temporary";

export interface Wallet {
  kind: WalletKind;
  address: `0x${string}`;
  client: Client;
}

const reader = createClient({ chain: CHAIN, account: createAccount(generatePrivateKey()) });

declare global {
  interface Window {
    ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
  }
}

export function hasInjectedWallet(): boolean {
  return typeof window !== "undefined" && !!window.ethereum;
}

export async function connectMetaMask(): Promise<Wallet> {
  if (!window.ethereum) throw new Error("No browser wallet found. Install MetaMask or use a temporary account.");
  const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts[0] as `0x${string}`;
  const client = createClient({ chain: CHAIN, account: address, provider: window.ethereum as never });
  await client.connect(NETWORK === "studio-dev" ? "studioDevnet" as never : "studionet");
  return { kind: "metamask", address, client };
}

export function openTemporaryAccount(): Wallet {
  let key = localStorage.getItem(BURNER_KEY) as `0x${string}` | null;
  if (!key) {
    key = generatePrivateKey();
    localStorage.setItem(BURNER_KEY, key);
  }
  const account = createAccount(key);
  return { kind: "temporary", address: account.address, client: createClient({ chain: CHAIN, account }) };
}

// ---------------------------------------------------------------- reads

const RATE_LIMITED = /rate limit|-32029|-32429|\b429\b/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Studio limits requests per IP (about 30 a minute). Reads are safe to repeat, so a rate-limited
// read waits and tries again instead of failing the page.
async function read<T>(functionName: string, args: unknown[] = []): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return (await reader.readContract({ address: CONTRACT, functionName, args: args as never })) as T;
    } catch (err) {
      if (attempt >= 4 || !RATE_LIMITED.test(String(err))) throw err;
      await sleep(8000 * (attempt + 1));
    }
  }
}

function plain(value: unknown): unknown {
  if (value instanceof Map) return Object.fromEntries([...value.entries()].map(([k, v]) => [k, plain(v)]));
  if (Array.isArray(value)) return value.map(plain);
  return value;
}
const big = (v: unknown) => (typeof v === "bigint" ? v : BigInt(String(v ?? 0)));
const num = (v: unknown) => Number(v ?? 0);

export type Status = "OPEN" | "KEPT" | "BROKEN" | "UNVERIFIABLE" | "EXPIRED";
export type Source = { type: "github"; repo: string } | { type: "feed"; url: string };
export interface Seen { id: string; status: "ok" | "missing"; in_window: number; late: number }
export interface Evidence { id: string; at: number; kind: string; title: string; text: string }
export interface Troth {
  id: number; promiser: string; promise: string; sources: Source[]; created_at: number; cutoff: number; deadline: number;
  bond: bigint; max_ratio: number; cap: bigint; challenged: bigint; challenger_count: number; status: Status; llm: boolean;
  evidence: Evidence[]; sources_seen: Seen[]; used: string[]; reasons: string[]; resolved_at: number; check_notes: string[];
}
export interface Stake { who: string; amount: bigint }
export interface TrothRecord { made: number; kept: number; broken: number; unverifiable: number; expired: number; open: number; troths: number[]; challenged: number[]; claimable: bigint }
export interface Stats { troths: number; resolved: number; min_lead_seconds: number; patience_seconds: number }

const strs = (v: unknown) => ((v as unknown[]) ?? []).map(String);

function toTroth(raw: unknown): Troth {
  const t = plain(raw) as { [k: string]: unknown };
  return {
    id: num(t.id), promiser: String(t.promiser), promise: String(t.promise),
    sources: ((t.sources as { [k: string]: unknown }[]) ?? []).map((x) => x.type === "github" ? { type: "github", repo: String(x.repo) } : { type: "feed", url: String(x.url) }),
    created_at: num(t.created_at), cutoff: num(t.cutoff), deadline: num(t.deadline), bond: big(t.bond), max_ratio: num(t.max_ratio),
    cap: big(t.cap), challenged: big(t.challenged), challenger_count: num(t.challenger_count), status: String(t.status) as Status,
    llm: Boolean(t.llm),
    evidence: ((t.evidence as { [k: string]: unknown }[]) ?? []).map((e) => ({ id: String(e.id), at: num(e.at), kind: String(e.kind), title: String(e.title), text: String(e.text ?? "") })),
    sources_seen: ((t.sources_seen as { [k: string]: unknown }[]) ?? []).map((x) => ({ id: String(x.id), status: String(x.status) as Seen["status"], in_window: num(x.in_window), late: num(x.late) })),
    used: strs(t.used), reasons: strs(t.reasons), resolved_at: num(t.resolved_at), check_notes: strs(t.check_notes),
  };
}

export async function getTime(): Promise<number> { return num(await read("get_time")); }

export async function getStats(): Promise<Stats> {
  const s = plain(await read("stats")) as { [k: string]: unknown };
  return { troths: num(s.troths), resolved: num(s.resolved), min_lead_seconds: num(s.min_lead_seconds), patience_seconds: num(s.patience_seconds) };
}

export async function listTroths(offset = 0, limit = 50): Promise<Troth[]> {
  return ((plain(await read("list_troths", [offset, limit])) as unknown[]) ?? []).map(toTroth);
}

export async function getTroth(id: number): Promise<Troth> { return toTroth(await read("get_troth", [id])); }

export async function challengesOf(id: number): Promise<Stake[]> {
  return ((plain(await read("challenges_of", [id])) as { [k: string]: unknown }[]) ?? []).map((x) => ({ who: String(x.who), amount: big(x.amount) }));
}

export async function getRecord(address: string): Promise<TrothRecord> {
  const r = plain(await read("record", [address.toLowerCase()])) as { [k: string]: unknown };
  return { made: num(r.made), kept: num(r.kept), broken: num(r.broken), unverifiable: num(r.unverifiable), expired: num(r.expired), open: num(r.open),
           troths: ((r.troths as unknown[]) ?? []).map(num), challenged: ((r.challenged as unknown[]) ?? []).map(num), claimable: big(r.claimable) };
}

export async function getBalance(address: string): Promise<bigint> {
  return (await reader.getBalance({ address: address as `0x${string}` })) as bigint;
}

// ---------------------------------------------------------------- writes

export type Stage = "estimating" | "signing" | "deciding" | "done";

export interface WriteResult { ok: boolean; hash: string; error?: string }

// claim sends GEN with Account.emit_transfer: external messages paid from the
// transaction's message budget, one allocation per recipient, or the VM stops with
// `fee below_minimum`. Unused budget is refunded.
const TRANSFER_GAS = 100_000n;

async function transferOptions(client: Client, recipients: `0x${string}`[]) {
  if (recipients.length === 0) return {};
  const { policy } = await client.estimateTransactionFees();
  const maxGasPrice = (BigInt(policy.receiptGasPrice) * 12n) / 10n; // 20% over the live price
  const budget = TRANSFER_GAS * maxGasPrice;
  return {
    totalMessageFees: budget * BigInt(recipients.length),
    messageAllocations: recipients.map((recipient) => ({
      messageType: 0, // External
      onAcceptance: false,
      recipient,
      budget,
      feeParams: encodeExternalMessageFeeParams({ gasLimit: TRANSFER_GAS, maxGasPrice }),
    })),
  };
}

export async function write(
  wallet: Wallet,
  functionName: string,
  args: unknown[],
  value: bigint,
  onStage: (s: Stage) => void,
  recipients: `0x${string}`[] = [],
): Promise<WriteResult> {
  onStage("estimating");
  const options = await transferOptions(wallet.client, recipients);
  let estimate;
  try {
    estimate = await wallet.client.estimateTransactionFeesForWrite({
      address: CONTRACT, functionName, args: args as never, value, ...(options as object),
    });
  } catch (err) {
    // Studio's simulator can fail on nondeterministic writes with a server error (-32603).
    // Fall back to the generic preset: a larger deposit, the unused part is refunded.
    // Contract errors ([EXPECTED] ...) are not server errors and still stop the write.
    if (!/internal error|-32603/i.test(String(err))) throw err;
    estimate = await wallet.client.estimateTransactionFees(options as never);
  }
  onStage("signing");
  const hash = (await wallet.client.writeContract({
    address: CONTRACT, functionName, args: args as never, value,
    fees: {
      distribution: estimate.distribution,
      feeValue: estimate.feeValue,
      ...(estimate.messageAllocations ? { messageAllocations: estimate.messageAllocations } : {}),
    } as never,
  })) as string;
  onStage("deciding");
  const tx = await wallet.client.waitForTransactionReceipt({ hash: hash as never, waitUntil: "decided", interval: 3000, retries: 150 });
  onStage("done");
  const ok = isSuccessful(tx);
  return { ok, hash, error: ok ? undefined : describeFailure(tx) };
}

const MARKER = /\[(EXPECTED|EXTERNAL|TRANSIENT|LLM_ERROR)\][^\u0000"]*/;

/** The contract's own error text in a receipt: a 1-byte tag plus the message, base64, somewhere under consensus_data. */
function contractError(tx: unknown): string | null {
  const seen = new Set<unknown>();
  const stack: unknown[] = [tx];
  while (stack.length) {
    const v = stack.pop();
    if (v === null || typeof v !== "object" || seen.has(v)) {
      if (typeof v === "string") {
        const hit = v.match(MARKER);
        if (hit) return hit[0];
        if (v.length >= 8 && v.length < 4000 && /^[A-Za-z0-9+/=]+$/.test(v)) {
          try { const h = atob(v).match(MARKER); if (h) return h[0]; } catch { /* not base64 */ }
        }
      }
      continue;
    }
    seen.add(v);
    for (const child of Object.values(v as Record<string, unknown>)) stack.push(child);
  }
  return null;
}

function describeFailure(tx: unknown): string {
  const t = tx as Record<string, unknown>;
  const status = String(t.statusName ?? t.status_name ?? "");
  if (status === "UNDETERMINED") return "Validators did not agree, so nothing was recorded. That is by design: try again and a new round of validators decides.";
  const err = contractError(tx);
  if (err?.startsWith("[TRANSIENT]")) return `A signal source was unreachable (${err.replace("[TRANSIENT] ", "")}). Outages never decide a petition: nothing was recorded, try again in a minute.`;
  if (err?.startsWith("[LLM_ERROR]")) return "A validator's model answered in the wrong shape. Nothing was recorded; try again.";
  if (err) return `The contract refused: ${err.replace(/^\[\w+\] /, "")}. Nothing changed.`;
  return "The network accepted the transaction, but the contract rejected it. Nothing changed.";
}

// Studio test networks fund accounts on request (sim_fundAccount). Test GEN only.
export async function addTestGen(address: string, amount = 2n * GEN): Promise<void> {
  await reader.request({ method: "sim_fundAccount", params: [address, Number(amount)] } as never);
}

export function explain(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  const m = text.match(/\[(EXPECTED|EXTERNAL|TRANSIENT|LLM_ERROR)\][^"\\]*/);
  if (m) return m[0].replace(/^\[\w+\] /, "");
  if (/user rejected|denied/i.test(text)) return "You cancelled the signature.";
  if (/rate limit|-32029|-32429|\b429\b/i.test(text)) {
    if (/per hour/i.test(text)) return "GenLayer Studio allows 500 requests an hour from one connection, and yours has used them. Reload in a few minutes.";
    return "GenLayer Studio is limiting requests from your connection right now. If your request was already sent it will still be processed: wait a minute and reload before trying again.";
  }
  return text.length > 220 ? text.slice(0, 220) + "…" : text;
}

