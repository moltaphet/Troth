import { useEffect, useState } from "react";
import type { Stats, Troth } from "../lib/genlayer";
import { getStats, getTime, listTroths } from "../lib/genlayer";
import { href } from "../lib/route";
import TrothCard from "../components/TrothCard";

export default function Home() {
  const [troths, setTroths] = useState<Troth[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setNow(await getTime());
        setStats(await getStats());
        setTroths(await listTroths(0, 50));
      } catch (e) {
        setError(String(e).slice(0, 200));
      }
    })();
  }, []);

  const kept = troths?.filter((t) => t.status === "KEPT").length ?? 0;
  const broken = troths?.filter((t) => t.status === "BROKEN").length ?? 0;

  return (
    <main>
      <section className="hero">
        <p className="kicker">Staked promises, judged in public</p>
        <h1>Put your money where <em>your roadmap is.</em></h1>
        <p className="lede">
          Stake GEN on a specific promise: a release, a tag, a post, by a date. Anyone who doubts you can stake against it.
          At the deadline, GenLayer validators read the sources themselves, count only what was published in time, and decide.
          Keep it and you take their stakes. Break it and they take your bond.
        </p>
        <div className="row" style={{ marginTop: 26 }}>
          <a className="btn btn-ink" href={href.make}>Make a promise</a>
          <a className="btn" href="#rules">The rules</a>
        </div>
      </section>

      {stats && (
        <dl className="stats" aria-label="Totals">
          <div><dt>Promises</dt><dd>{stats.troths}</dd></div>
          <div><dt>Resolved</dt><dd>{stats.resolved}</dd></div>
          <div><dt>Kept</dt><dd className="t-kept">{kept}</dd></div>
          <div><dt>Broken</dt><dd className="t-broken">{broken}</dd></div>
        </dl>
      )}

      <section aria-labelledby="feed">
        <h2 id="feed" className="section-title">The ledger</h2>
        {error && <p className="error" role="alert">Could not read the contract: {error}</p>}
        {!troths && !error && <p className="muted">Reading promises from GenLayer…</p>}
        {troths?.length === 0 && <p className="muted">No promises yet. <a href={href.make}>Make the first one.</a></p>}
        <div className="cards">{troths?.map((t) => <TrothCard key={t.id} t={t} now={now} />)}</div>
      </section>

      <section id="rules" aria-labelledby="rules-title">
        <h2 id="rules-title" className="section-title">The rules</h2>
        <ol className="rules">
          <li><b>Be specific or be refused.</b> When you make a promise, validators check that it can be judged from the sources you list. "Big news soon" never gets a stake.</li>
          <li><b>Challengers commit early.</b> Stakes against you close at a cutoff you set, and are capped at a multiple of your bond, so you know the worst case.</li>
          <li><b>Only on-time evidence counts.</b> Every validator keeps only releases, tags and posts dated by the source between your promise and your deadline. Shipping late does not keep a promise; shipping before you promised does not count.</li>
          <li><b>Nothing in the window is a broken promise,</b> decided without a model. Otherwise validators judge the evidence and must agree on the outcome.</li>
          <li><b>Outages never decide.</b> If a source can't be reached, nothing is resolved and anyone can try again.</li>
          <li><b>Your record is public.</b> Every address carries its count of promises kept and broken.</li>
        </ol>
      </section>
    </main>
  );
}
