import type { Troth } from "../lib/genlayer";
import { gen, OUTCOME, PHASE_LABEL, phaseOf, short, span } from "../lib/format";
import { href } from "../lib/route";

export default function TrothCard({ t, now }: { t: Troth; now: number }) {
  const phase = phaseOf(t, now);
  const o = OUTCOME[t.status];
  return (
    <a className={`card tone-${o.tone}`} href={href.troth(t.id)}>
      <span className="card-top">
        <span className="card-no">No. {t.id}</span>
        {t.status === "OPEN"
          ? <span className="card-phase">{PHASE_LABEL[phase]}{phase !== "due" ? ` · ${span((phase === "challenge" ? t.cutoff : t.deadline) - now)}` : ""}</span>
          : <span className={`seal seal-${o.tone}`}>{o.word}</span>}
      </span>
      <span className="card-promise">“{t.promise}”</span>
      <span className="card-foot">
        <span>{short(t.promiser)} staked <b>{gen(t.bond)}</b></span>
        <span>{t.challenger_count ? `${gen(t.challenged)} against` : "unchallenged"}</span>
      </span>
    </a>
  );
}
