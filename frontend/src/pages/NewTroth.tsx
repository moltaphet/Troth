import { useEffect, useState } from "react";
import type { Stats, Wallet } from "../lib/genlayer";
import { getStats, getTime, listTroths } from "../lib/genlayer";
import { date, span } from "../lib/format";
import { href } from "../lib/route";
import { STAGE_TEXT, useWrite } from "../lib/useWrite";
import Connect from "../components/Connect";

type Row = { type: "github" | "feed"; value: string };
const toWei = (v: string) => BigInt(Math.round(Number(v || 0) * 1e6)) * 10n ** 12n;
const EXAMPLE = "A GitHub release tagged v1.0.0 whose notes announce mainnet is published in acme/protocol before the deadline.";
const UNITS: Record<string, number> = { minutes: 60, hours: 3600, days: 86400 };

export default function NewTroth({ wallet, onWallet }: { wallet: Wallet | null; onWallet: (w: Wallet) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [now, setNow] = useState(0);
  const [promise, setPromise] = useState("");
  const [rows, setRows] = useState<Row[]>([{ type: "github", value: "" }]);
  const [lead, setLead] = useState("30");
  const [unit, setUnit] = useState("days");
  const [cutPct, setCutPct] = useState("50");
  const [bond, setBond] = useState("5");
  const [ratio, setRatio] = useState("3");

  useEffect(() => { getStats().then(setStats).catch(() => {}); getTime().then(setNow).catch(() => {}); }, []);
  const w = useWrite(wallet, async () => {});

  const sources = rows.filter((r) => r.value.trim()).map((r) => r.type === "github"
    ? { type: "github", repo: r.value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, "") }
    : { type: "feed", url: r.value.trim() });
  const leadSeconds = Math.round(Number(lead) * (UNITS[unit] ?? 86400));
  const cutSeconds = Math.max(1, Math.round(leadSeconds * Math.min(100, Math.max(1, Number(cutPct))) / 100));
  const problems = [
    promise.trim().length < 20 && "a specific promise (20+ characters)",
    sources.length === 0 && "at least one evidence source",
    stats && leadSeconds < stats.min_lead_seconds && `a deadline at least ${span(stats.min_lead_seconds)} away`,
    !(Number(bond) > 0) && "a bond",
    !(Number(ratio) >= 1 && Number(ratio) <= 10) && "a challenge cap between 1 and 10",
  ].filter(Boolean) as string[];

  async function submit() {
    const t = await getTime();
    const ok = await w.run("Promise made.", "make_troth",
      [promise.trim(), JSON.stringify(sources), t + leadSeconds, t + cutSeconds, Number(ratio)], toWei(bond));
    if (ok) {
      const newest = await listTroths(0, 1);
      if (newest[0]) window.location.hash = href.troth(newest[0].id);
    }
  }
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <main className="new">
      <p className="kicker">Make a promise</p>
      <h1>Say exactly what, where, <em>and by when.</em></h1>
      <p className="lede">Validators read your promise first. If it can't be judged from the sources you list, it is refused and nothing is staked.</p>

      <form className="form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label>The promise
          <textarea rows={3} maxLength={600} value={promise} onChange={(e) => setPromise(e.target.value)} placeholder={EXAMPLE} />
          <span className="hint">Name the artifact (a release tag, a post title, its content) and the source it will appear in. "Great progress" and "big news" are refused.</span>
        </label>

        <fieldset>
          <legend>Evidence sources <span className="hint">(1 to 4)</span></legend>
          {rows.map((r, i) => (
            <div className="src-row" key={i}>
              <select aria-label="Source type" value={r.type} onChange={(e) => set(i, { type: e.target.value as Row["type"] })}>
                <option value="github">GitHub releases &amp; tags</option>
                <option value="feed">RSS / Atom feed</option>
              </select>
              <input aria-label={r.type === "github" ? "owner/name" : "Feed URL"} value={r.value} onChange={(e) => set(i, { value: e.target.value })}
                placeholder={r.type === "github" ? "owner/name" : "https://blog.example.com/feed.xml"} />
              {rows.length > 1 && <button type="button" className="btn btn-small" aria-label="Remove source" onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</button>}
            </div>
          ))}
          {rows.length < 4 && <button type="button" className="link" onClick={() => setRows([...rows, { type: "feed", value: "" }])}>+ Add a source</button>}
        </fieldset>

        <div className="grid3">
          <label>Deadline in
            <span className="row nowrap"><input inputMode="decimal" value={lead} onChange={(e) => setLead(e.target.value)} />
              <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)}><option>minutes</option><option>hours</option><option>days</option></select></span>
            <span className="hint">{now ? date(now + leadSeconds) : ""}</span>
          </label>
          <label>Challenges close at, % of the way
            <input inputMode="numeric" value={cutPct} onChange={(e) => setCutPct(e.target.value)} />
            <span className="hint">{now ? date(now + cutSeconds) : ""}</span>
          </label>
          <label>Bond, GEN<input inputMode="decimal" value={bond} onChange={(e) => setBond(e.target.value)} /></label>
          <label>Challenge cap, × bond<input inputMode="numeric" value={ratio} onChange={(e) => setRatio(e.target.value)} />
            <span className="hint">At most {Number(bond || 0) * Number(ratio || 0)} GEN can be staked against you.</span></label>
        </div>

        {!wallet && <Connect onWallet={onWallet} why="Connect to stake your bond on this promise." />}
        {wallet && (
          <>
            {problems.length > 0 && <p className="hint">Still needed: {problems.join(", ")}.</p>}
            <button type="submit" className="btn btn-ink" disabled={w.busy || problems.length > 0}>Stake {bond || 0} GEN on it</button>
          </>
        )}
        {w.stage && <p className="stage" role="status">{w.stage === "deciding" ? "Validators are checking that your promise can be judged" : STAGE_TEXT[w.stage]}…</p>}
        {w.error && <p className="error" role="alert">{w.error}</p>}
      </form>
    </main>
  );
}
