import { useCallback, useEffect, useState } from "react";
import type { Stake, Troth, Wallet } from "../lib/genlayer";
import { addTestGen, challengesOf, getBalance, getTime, getTroth, GEN } from "../lib/genlayer";
import { date, evidenceHref, gen, OUTCOME, PHASE_LABEL, phaseOf, seenLabel, short, sourceHref, sourceLabel, span } from "../lib/format";
import { href } from "../lib/route";
import { STAGE_TEXT, useWrite } from "../lib/useWrite";
import Connect from "../components/Connect";

type Props = { id: number; wallet: Wallet | null; onWallet: (w: Wallet) => void };
const toWei = (v: string) => BigInt(Math.round(Number(v || 0) * 1e6)) * 10n ** 12n;

export default function TrothPage({ id, wallet, onWallet }: Props) {
  const [t, setT] = useState<Troth | null>(null);
  const [stakes, setStakes] = useState<Stake[] | null>(null);
  const [now, setNow] = useState(0);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [amount, setAmount] = useState("1");

  const load = useCallback(async () => {
    try {
      setNow(await getTime());
      setT(await getTroth(id));
      setStakes(await challengesOf(id));
      if (wallet) setBalance(await getBalance(wallet.address));
    } catch (e) {
      setLoadError(String(e).slice(0, 200));
    }
  }, [id, wallet]);
  useEffect(() => { load(); }, [load]);
  const w = useWrite(wallet, load);

  if (loadError) return <main><p className="error" role="alert">Could not read promise {id}: {loadError}</p></main>;
  if (!t) return <main><p className="muted">Reading promise {id} from GenLayer…</p></main>;

  const phase = phaseOf(t, now);
  const o = OUTCOME[t.status];
  const me = wallet?.address.toLowerCase() ?? "";
  const left = t.cap - t.challenged;
  const elapsed = Math.min(1, Math.max(0, (now - t.created_at) / Math.max(1, t.deadline - t.created_at)));
  const cutAt = (t.cutoff - t.created_at) / Math.max(1, t.deadline - t.created_at);

  return (
    <main className="troth-page">
      <a className="back" href={href.home}>← All promises</a>

      <article className={`pledge tone-${o.tone}`}>
        <p className="kicker">Troth No. {t.id} · {PHASE_LABEL[phase]}</p>
        <blockquote className="promise">“{t.promise}”</blockquote>
        <p className="by">Promised by <a href={href.record(t.promiser)}>{short(t.promiser)}</a> on {date(t.created_at)}, with <b>{gen(t.bond)}</b> at stake.</p>
        {t.status !== "OPEN" && <div className={`big-seal seal-${o.tone}`} aria-label={`Outcome: ${o.word}`}>{o.word}</div>}

        <div className="timeline" aria-label="Timeline">
          <div className="bar"><span className="fill" style={{ width: `${elapsed * 100}%` }} /><span className="cut" style={{ left: `${cutAt * 100}%` }} /></div>
          <div className="marks">
            <span>Made<br /><b>{date(t.created_at)}</b></span>
            <span style={{ textAlign: "center" }}>Challenges close<br /><b>{date(t.cutoff)}</b></span>
            <span style={{ textAlign: "right" }}>Deadline<br /><b>{date(t.deadline)}</b></span>
          </div>
        </div>

        <dl className="facts">
          <dt>Evidence sources</dt>
          <dd>{t.sources.map((s) => <a key={sourceLabel(s)} className="mono" href={sourceHref(s)} target="_blank" rel="noreferrer">{sourceLabel(s)}</a>)}</dd>
          <dt>Against it</dt>
          <dd>{gen(t.challenged)} from {t.challenger_count} challenger{t.challenger_count === 1 ? "" : "s"} · cap {gen(t.cap)} ({t.max_ratio}× the bond)</dd>
          {t.check_notes.length > 0 && <><dt>Validators noted</dt><dd className="muted">{t.check_notes.join("; ")}</dd></>}
        </dl>
      </article>

      {t.status !== "OPEN" && (
        <section aria-labelledby="verdict">
          <h2 id="verdict" className="section-title">The verdict</h2>
          <p className="v-line"><b>{o.line}</b> <span className="muted">{t.llm ? "Decided by validator judgment" : "Decided by the deterministic guard, no model asked"}, {date(t.resolved_at)}.</span></p>
          {t.reasons.length > 0 && <ul className="reasons">{t.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
          <table className="sources">
            <thead><tr><th>Source</th><th>Status</th><th>In the window</th><th>After the deadline</th></tr></thead>
            <tbody>{t.sources_seen.map((s) => (
              <tr key={s.id}><td>{seenLabel(s.id)}</td><td>{s.status === "ok" ? "read" : <i>not found</i>}</td><td>{s.in_window}</td><td>{s.late ? <span className="t-broken">{s.late} (ignored)</span> : 0}</td></tr>
            ))}</tbody>
          </table>
          {t.evidence.length > 0 && (
            <ul className="evidence">
              {t.evidence.map((e) => (
                <li key={e.id} className={t.used.includes(e.id) ? "used" : ""}>
                  <span className="ev-kind">{e.kind}</span>
                  <a href={evidenceHref(e.id)} target="_blank" rel="noreferrer">{e.title}</a>
                  <span className="muted"> {date(e.at)}</span>
                  {t.used.includes(e.id) && <span className="cited">cited</span>}
                  {e.text && <p>{e.text}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {t.status === "OPEN" && (
        <section aria-labelledby="act">
          <h2 id="act" className="section-title">{phase === "due" ? "Resolve it" : phase === "challenge" ? "Doubt it?" : "Waiting for the deadline"}</h2>
          {phase === "waiting" && <p className="muted">Challenges are closed. Anyone can resolve it in {span(t.deadline - now)}.</p>}
          {!wallet && phase !== "waiting" && <Connect onWallet={onWallet} why={phase === "due" ? "Connect to ask the validators for the verdict." : "Connect to stake against this promise."} />}
          {wallet && (
            <p className="hint">You are {short(wallet.address)}. Balance {balance === null ? "…" : gen(balance)}.{" "}
              {wallet.kind === "temporary" && <button type="button" className="link" onClick={async () => { await addTestGen(wallet.address, 5n * GEN); load(); }}>Add 5 test GEN</button>}</p>
          )}
          {wallet && phase === "challenge" && me !== t.promiser && (
            <div className="panel">
              <p className="hint">If the promise is broken you get your stake back plus a share of the {gen(t.bond)} bond, in proportion to your stake. If it is kept, the promiser takes your stake. {gen(left)} of room left.</p>
              <div className="row">
                <label className="sr" htmlFor="amt">Stake in GEN</label>
                <input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 120 }} />
                <button type="button" className="btn btn-ink" disabled={w.busy || !(Number(amount) > 0) || toWei(amount) > left}
                  onClick={() => w.run("Challenge staked.", "challenge", [t.id], toWei(amount))}>Stake against it</button>
              </div>
            </div>
          )}
          {wallet && phase === "challenge" && me === t.promiser && <p className="muted">This is your promise. Now go keep it.</p>}
          {wallet && phase === "due" && (
            <div className="panel">
              <p className="hint">Every validator reads the sources, keeps only what was published between {date(t.created_at)} and {date(t.deadline)}, and decides. About a minute.</p>
              <button type="button" className="btn btn-ink" disabled={w.busy} onClick={() => w.run("Resolved. Winners can claim from their record page.", "resolve", [t.id])}>Resolve now</button>
            </div>
          )}
          {w.stage && <p className="stage" role="status">{STAGE_TEXT[w.stage]}…</p>}
          {w.error && <p className="error" role="alert">{w.error}</p>}
          {w.notice && <p className="notice" role="status">{w.notice}</p>}
        </section>
      )}

      <section aria-labelledby="against">
        <h2 id="against" className="section-title">Challengers</h2>
        {!stakes && <p className="muted">Reading challenges…</p>}
        {stakes?.length === 0 && <p className="muted">Nobody has staked against this promise.</p>}
        {stakes && stakes.length > 0 && (
          <ul className="stakes">{stakes.map((s) => <li key={s.who}><a className="mono" href={href.record(s.who)}>{short(s.who)}</a><span>{gen(s.amount)}</span></li>)}</ul>
        )}
        {t.status !== "OPEN" && wallet && <p className="hint"><a href={href.record(wallet.address)}>Your record and anything you can claim</a></p>}
      </section>
    </main>
  );
}
