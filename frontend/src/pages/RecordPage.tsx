import { useCallback, useEffect, useState } from "react";
import type { Troth, TrothRecord, Wallet } from "../lib/genlayer";
import { getRecord, getTime, getTroth } from "../lib/genlayer";
import { gen, short } from "../lib/format";
import { STAGE_TEXT, useWrite } from "../lib/useWrite";
import TrothCard from "../components/TrothCard";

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
    <main>
      <p className="kicker">Track record</p>
      <h1 className="addr-title">{short(address)}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {!rec && !error && <p className="muted">Reading the record…</p>}
      {rec && (
        <>
          <dl className="stats">
            <div><dt>Promised</dt><dd>{rec.made}</dd></div>
            <div><dt>Kept</dt><dd className="t-kept">{rec.kept}</dd></div>
            <div><dt>Broken</dt><dd className="t-broken">{rec.broken}</dd></div>
            <div><dt>Kept ratio</dt><dd>{decided ? `${Math.round((rec.kept / decided) * 100)}%` : "—"}</dd></div>
          </dl>
          <p className="hint">{rec.open} open · {rec.unverifiable} unverifiable · challenged {rec.challenged.length} promise{rec.challenged.length === 1 ? "" : "s"}</p>
          {rec.claimable > 0n && (
            <div className="panel claim">
              <p><b>{gen(rec.claimable)}</b> {mine ? "is yours to claim." : "waiting to be claimed."}</p>
              {mine && <button type="button" className="btn btn-ink" disabled={w.busy}
                onClick={() => w.run("Claimed. The GEN is in your wallet.", "claim", [], 0n, [wallet!.address])}>Claim</button>}
            </div>
          )}
          {w.stage && <p className="stage" role="status">{STAGE_TEXT[w.stage]}…</p>}
          {w.error && <p className="error" role="alert">{w.error}</p>}
          {w.notice && <p className="notice" role="status">{w.notice}</p>}
          <h2 className="section-title">Promises made</h2>
          {made?.length === 0 && <p className="muted">None yet.</p>}
          <div className="cards">{made?.map((t) => <TrothCard key={t.id} t={t} now={now} />)}</div>
        </>
      )}
    </main>
  );
}
