import { useCallback, useEffect, useState } from "react";
import type { Troth, TrothRecord, Wallet } from "../lib/genlayer";
import { getRecord, getTime, getTroth } from "../lib/genlayer";
import { gen, short } from "../lib/format";
import { STAGE_TEXT, useWrite } from "../lib/useWrite";
import PromiseRow from "../components/PromiseRow";

export default function RecordPage({ address, wallet }: { address: string; wallet: Wallet | null }) {
  const [rec, setRec] = useState<TrothRecord | null>(null);
  const [made, setMade] = useState<Troth[] | null>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setNow(await getTime());
      const r = await getRecord(address);
      setRec(r);
      const out: Troth[] = [];
      for (const id of [...r.troths].reverse()) out.push(await getTroth(id));   // sequential: Studio limits requests per IP
      setMade(out);
    } catch (e) {
      setError(String(e).slice(0, 200));
    }
  }, [address]);
  useEffect(() => { load(); }, [load]);
  const w = useWrite(wallet, load);
  const mine = wallet?.address.toLowerCase() === address;
  const decided = rec ? rec.kept + rec.broken + rec.unverifiable : 0;

  return (
    <main className="record-page">
      <p className="t-no">Track record{mine ? " (you)" : ""}</p>
      <h1 className="addr-title">{short(address)}</h1>
      {error && <p className="error" role="alert">The record could not be read from GenLayer: {error}. Reload to try again.</p>}
      {!rec && !error && <p className="muted">Reading the record…</p>}
      {rec && (
        <>
          <p className="tally-line">
            {rec.made ? <>Kept <b className="k">{rec.kept}</b> of {decided} decided promise{decided === 1 ? "" : "s"}{rec.broken ? <>, broke <b className="b">{rec.broken}</b></> : ""}{rec.unverifiable ? `, ${rec.unverifiable} unverifiable` : ""}{rec.expired ? `, ${rec.expired} expired without a verdict` : ""}{rec.open ? `, ${rec.open} still open` : ""}.</> : "Has not made a promise yet."}
            {rec.challenged.length > 0 && ` Staked against ${rec.challenged.length} promise${rec.challenged.length === 1 ? "" : "s"}.`}
          </p>
          {made && made.length > 0 && (
            <ol className="tally" aria-label="Each promise, oldest first">
              {[...made].reverse().map((t) => <li key={t.id} className={`o-${t.status.toLowerCase()}`} title={`Promise ${t.id}: ${t.status.toLowerCase()}`} />)}
            </ol>
          )}
          {rec.claimable > 0n && (
            <div className="panel claim">
              <p><b>{gen(rec.claimable)}</b> {mine ? "is yours to claim." : "is waiting to be claimed by this address."}</p>
              {mine && <button type="button" className="btn btn-primary" disabled={w.busy}
                onClick={() => w.run("Claimed. The GEN is in your wallet.", "claim", [], 0n, [wallet!.address])}>Claim {gen(rec.claimable)}</button>}
            </div>
          )}
          {w.stage && <p className="stage" role="status">{STAGE_TEXT[w.stage]}…</p>}
          {w.error && <p className="error" role="alert">{w.error}</p>}
          {w.notice && <p className="notice" role="status">{w.notice}</p>}
          <section className="ledger">
            <div className="ledger-head"><h2>Promises made</h2></div>
            {made?.length === 0 && <p className="muted">None yet.</p>}
            {!made && <p className="muted">Reading promises…</p>}
            <ol className="rows">{made?.map((t) => <PromiseRow key={t.id} t={t} now={now} />)}</ol>
          </section>
        </>
      )}
    </main>
  );
}
