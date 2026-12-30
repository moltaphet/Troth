import { useEffect, useState } from "react";
import type { Troth } from "../lib/genlayer";
import { getTime, listTroths } from "../lib/genlayer";
import { OUTCOME } from "../lib/format";
import { href } from "../lib/route";
import Window from "../components/Window";
import PromiseRow from "../components/PromiseRow";

export default function Home() {
  const [troths, setTroths] = useState<Troth[] | null>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setNow(await getTime());
        setTroths(await listTroths(0, 50));
      } catch (e) {
        setError(String(e).slice(0, 200));
      }
    })();
  }, []);

  // The hero shows a real ruling: the newest kept promise with cited evidence, else the newest resolved one.
  const featured = troths?.find((t) => t.status === "KEPT" && t.used.length) ?? troths?.find((t) => t.status !== "OPEN") ?? null;
  const kept = troths?.filter((t) => t.status === "KEPT").length ?? 0;
  const broken = troths?.filter((t) => t.status === "BROKEN").length ?? 0;

  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <h1>Promise it with money on the line.</h1>
          <p className="lede">
            Stake GEN on something you will publish by a date: a release, a blog post. Anyone who doubts you can stake
            against it. At the deadline, GenLayer validators read your sources and count only what landed inside the window.
          </p>
          <div className="actions">
            <a className="btn btn-primary" href={href.make}>Make a promise</a>
            <a className="btn-text" href="#rules">How it is judged</a>
          </div>
        </div>

        {featured && (
          <a className={`exhibit o-${featured.status.toLowerCase()}`} href={href.troth(featured.id)}>
            <span className="exhibit-verdict">{OUTCOME[featured.status].word}</span>
            <span className="exhibit-promise">{featured.promise}</span>
            <Window t={featured} now={now} />
            <span className="exhibit-reason">{featured.reasons[0] ?? OUTCOME[featured.status].line}</span>
          </a>
        )}
        {!featured && !error && <div className="exhibit exhibit-empty">{troths ? "The first ruling will appear here." : "Reading the latest ruling…"}</div>}
      </section>

      <section className="ledger" aria-labelledby="ledger">
        <div className="ledger-head">
          <h2 id="ledger">Every promise</h2>
          {troths && <p>{troths.length} made, {kept} kept, {broken} broken</p>}
        </div>
        {error && <p className="error" role="alert">The promises could not be read from GenLayer: {error}. Reload to try again.</p>}
        {!troths && !error && <p className="muted">Reading promises from GenLayer…</p>}
        {troths?.length === 0 && <p className="muted">Nobody has promised anything yet. <a href={href.make}>Make the first promise.</a></p>}
        <ol className="rows">
          {troths?.map((t) => <PromiseRow key={t.id} t={t} now={now} />)}
        </ol>
      </section>

      <section id="rules" className="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">How a promise is judged</h2>
        <div className="rule-grid">
          <div><h3>Specific, or refused</h3><p>Before any money moves, validators check that your promise can be settled from the sources you list. "Big news soon" is turned away.</p></div>
          <div><h3>Doubters commit early</h3><p>Stakes against you close at a time you choose and are capped at a multiple of your bond, so you know the most you can lose.</p></div>
          <div><h3>Only the window counts</h3><p>Validators keep only releases and posts the source dates between your promise and your deadline. Shipping late doesn't keep it. Shipping early doesn't either.</p></div>
          <div><h3>An empty window is broken</h3><p>If nothing landed in time, the promise is broken on the dates alone. Otherwise every validator judges the evidence, and they have to agree.</p></div>
          <div><h3>Outages decide nothing</h3><p>If a source can't be reached, nothing is resolved, and anyone can try again. If no verdict comes in time, everyone gets their own money back.</p></div>
          <div><h3>Your record follows you</h3><p>Every address shows how many promises it kept and broke.</p></div>
        </div>
      </section>
    </main>
  );
}
