import type { Troth } from "../lib/genlayer";
import { gen, OUTCOME, PHASE_LABEL, phaseOf, short, span } from "../lib/format";
import { href } from "../lib/route";
import Window from "./Window";

export default function PromiseRow({ t, now }: { t: Troth; now: number }) {
  const phase = phaseOf(t, now);
  return (
    <li>
      <a className={`row-link o-${t.status.toLowerCase()}`} href={href.troth(t.id)}>
        <span className="r-promise">{t.promise}</span>
        <Window t={t} now={now} size="mini" />
        <span className="r-meta">
          <span className="r-status">{t.status === "OPEN" ? PHASE_LABEL[phase] : OUTCOME[t.status].word}</span>
          <span className="r-sub">
            {t.status === "OPEN" && phase !== "due" ? `${span((phase === "challenge" ? t.cutoff : t.deadline) - now)} left, ` : ""}
            {gen(t.bond)} by {short(t.promiser)}{t.challenger_count ? `, ${gen(t.challenged)} against` : ""}
          </span>
        </span>
      </a>
    </li>
  );
}
