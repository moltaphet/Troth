import { useCallback, useEffect, useState } from "react";
import type { Stake, Troth, Wallet } from "../lib/genlayer";
import { addTestGen, challengesOf, getBalance, getStats, getTime, getTroth, GEN } from "../lib/genlayer";
import { date, evidenceHref, gen, OUTCOME, PHASE_LABEL, phaseOf, seenLabel, short, sourceHref, sourceLabel, span } from "../lib/format";
import { href } from "../lib/route";
import { STAGE_TEXT, useWrite } from "../lib/useWrite";
import Connect from "../components/Connect";
import Window from "../components/Window";

type Props = { id: number; wallet: Wallet | null; onWallet: (w: Wallet) => void };
const toWei = (v: string) => BigInt(Math.round(Number(v || 0) * 1e6)) * 10n ** 12n;

export default function TrothPage({ id, wallet, onWallet }: Props) {
  const [t, setT] = useState<Troth | null>(null);
  const [stakes, setStakes] = useState<Stake[] | null>(null);
  const [now, setNow] = useState(0);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [patience, setPatience] = useState(0);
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
  useEffect(() => { getStats().then((s) => setPatience(s.patience_seconds)).catch(() => {}); }, []);
  const w = useWrite(wallet, load);

  if (loadError) return <main><p className="error" role="alert">Could not read promise {id}: {loadError}</p></main>;
  if (!t) return <main><p className="muted">Reading promise {id} from GenLayer…</p></main>;

  const phase = phaseOf(t, now);
  const o = OUTCOME[t.status];
  const me = wallet?.address.toLowerCase() ?? "";
  const expiresAt = t.deadline + 2 * patience;
  const canExpire = t.status === "OPEN" && patience > 0 && now > expiresAt;
  const left = t.cap - t.challenged;

  return (
    <main className="troth-page">
      <a className="back" href={href.home}>Back to every promise</a>

      <header className={`t-head o-${o.tone}`}>
        <p className="t-no">Promise {t.id}, made by <a href={href.record(t.promiser)}>{short(t.promiser)}</a> on {date(t.created_at)}</p>
        <h1 className="t-promise">{t.promise}</h1>
        <p className="t-status">
          <span className="t-word">{t.status === "OPEN" ? PHASE_LABEL[phase] : o.word}</span>
          {t.status === "OPEN"
            ? phase === "due" ? " The deadline has passed. Anyone can ask for the verdict." : ` ${span((phase === "challenge" ? t.cutoff : t.deadline) - now)} until ${phase === "challenge" ? "challenges close" : "the deadline"}.`
            : ` ${o.line}`}
        </p>
      </header>

      <Window t={t} now={now} />

      <section className="scale" aria-label="What is staked">
        <div className="scale-bar" role="img" aria-label={`${gen(t.bond)} bond against ${gen(t.challenged)} of challenges, cap ${gen(t.cap)}`}>
          <span className="s-bond" style={{ flexGrow: Number(t.bond / 10n ** 15n) }} />
          <span className="s-against" style={{ flexGrow: Number(t.challenged / 10n ** 15n) }} />
          {t.status === "OPEN" && <span className="s-room" style={{ flexGrow: Number((t.cap - t.challenged) / 10n ** 15n) }} />}
        </div>
        <dl className="scale-key">
          <div><dt>Bond</dt><dd>{gen(t.bond)}</dd></div>
          <div><dt>Against it</dt><dd>{gen(t.challenged)}<small> from {t.challenger_count} challenger{t.challenger_count === 1 ? "" : "s"}</small></dd></div>
          {t.status === "OPEN" && <div><dt>Room left</dt><dd>{gen(left)}<small> of a {t.max_ratio}× cap</small></dd></div>}
        </dl>
        <p className="sources-line">Judged from {t.sources.map((s, i) => <span key={sourceLabel(s)}>{i ? ", " : ""}<a href={sourceHref(s)} target="_blank" rel="noreferrer">{sourceLabel(s)}</a></span>)}
          {t.check_notes.length > 0 && <span className="muted">. When it was made, validators noted: {t.check_notes.join("; ")}</span>}</p>
      </section>

      {t.status !== "OPEN" && (
        <section className="verdict" aria-labelledby="verdict">
          <h2 id="verdict">{t.status === "EXPIRED" ? "Why there is no verdict" : `Why it was ${o.word.toLowerCase()}`}</h2>
          <p className="ruled-by">{t.status === "EXPIRED" ? "Closed and refunded" : t.llm ? "Every validator judged the evidence and agreed" : "Decided on the dates alone; no model was asked"}, {date(t.resolved_at)}.</p>
          {t.reasons.length > 0 && <ul className="reasons">{t.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
          {t.evidence.length > 0 && (
            <ul className="evidence">
              {t.evidence.map((e) => (
                <li key={e.id} className={t.used.includes(e.id) ? "is-cited" : ""}>
                  <div className="ev-head">
                    <a href={evidenceHref(e.id)} target="_blank" rel="noreferrer">{e.title}</a>
                    {t.used.includes(e.id) && <span className="cited">Cited in the verdict</span>}
                  </div>
                  <p className="ev-when">{e.kind} in {seenLabel(e.id).split("#")[0]}, {date(e.at)}</p>
                  {e.text && <p className="ev-text">{e.text}</p>}
                </li>
              ))}
            </ul>
          )}
          {t.sources_seen.length > 0 && <table className="sources">
            <thead><tr><th>Source</th><th>Read</th><th>Inside the window</th><th>After the deadline</th></tr></thead>
            <tbody>{t.sources_seen.map((s) => (
              <tr key={s.id}><td>{seenLabel(s.id)}</td><td>{s.status === "ok" ? "Yes" : "Could not be read"}</td><td>{s.in_window}</td><td>{s.late ? <span className="late">{s.late}, ignored</span> : 0}</td></tr>
            ))}</tbody>
          </table>}
        </section>
      )}

      {t.status === "OPEN" && (
        <section className="act" aria-labelledby="act">
          <h2 id="act">{phase === "due" ? "Ask for the verdict" : phase === "challenge" ? "Stake against it" : "Waiting for the deadline"}</h2>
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
          {wallet && phase === "challenge" && me === t.promiser && <p className="muted">This is your promise. Publish it inside the window.</p>}
          {wallet && phase === "due" && (
            <div className="panel">
              <p className="hint">Every validator reads the sources, keeps only what was published between {date(t.created_at)} and {date(t.deadline)}, and decides. About a minute.</p>
              <button type="button" className="btn btn-ink" disabled={w.busy} onClick={() => w.run("The verdict is in. Winners can claim from their record page.", "resolve", [t.id])}>Ask for the verdict</button>
              {canExpire
                ? <p className="hint">No verdict has come in {span(2 * patience)}. If the sources can't be read, anyone can close it and everyone gets their own money back.{" "}
                    <button type="button" className="link" disabled={w.busy} onClick={() => w.run("Closed. Everyone can claim their own money back.", "expire", [t.id])}>Close it and refund everyone</button></p>
                : patience > 0 && <p className="hint">If no verdict comes by {date(expiresAt)}, anyone can close it and everyone gets their own money back.</p>}
            </div>
          )}
          {w.stage && <p className="stage" role="status">{STAGE_TEXT[w.stage]}…</p>}
          {w.error && <p className="error" role="alert">{w.error}</p>}
          {w.notice && <p className="notice" role="status">{w.notice}</p>}
        </section>
      )}

      <section className="against" aria-labelledby="against">
        <h2 id="against">Who staked against it</h2>
        {!stakes && <p className="muted">Reading challenges…</p>}
        {stakes?.length === 0 && <p className="muted">Nobody has staked against this promise.</p>}
        {stakes && stakes.length > 0 && (
          <ul className="stakes">{stakes.map((s) => <li key={s.who}><a className="addr" href={href.record(s.who)}>{short(s.who)}</a><span>{gen(s.amount)}</span></li>)}</ul>
        )}
        {t.status !== "OPEN" && wallet && <p className="hint"><a href={href.record(wallet.address)}>Your record and anything you can claim</a></p>}
      </section>
    </main>
  );
}
