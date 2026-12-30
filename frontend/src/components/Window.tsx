import type { Troth } from "../lib/genlayer";
import { date } from "../lib/format";

type Props = { t: Troth; now: number; size?: "mini" | "large" };

/** The promise's window, from the moment it was made to its deadline. Evidence sits at its real
 *  timestamp; anything after the deadline falls past the line and does not count. */
export default function Window({ t, now, size = "large" }: Props) {
  const len = Math.max(1, t.deadline - t.created_at);
  const late = t.sources_seen.reduce((n, s) => n + s.late, 0);
  const open = t.status === "OPEN";
  const pos = (at: number) => Math.min(100, Math.max(0, ((at - t.created_at) / len) * 100));
  const cut = pos(t.cutoff);
  // The label follows its line inside the band (87% of the axis) but keeps clear of the labels at both ends.
  const cutLabel = Math.min(74, Math.max(24, cut)) * 0.87;
  const nowAt = pos(now);
  const used = new Set(t.used);
  const tone = t.status.toLowerCase();
  // When the whole window is one day, the axis names the day once and then gives times.
  const oneDay = new Date(t.created_at * 1000).toISOString().slice(0, 10) === new Date(t.deadline * 1000).toISOString().slice(0, 10);
  const at = (ts: number, first = false) => oneDay && !first ? new Date(ts * 1000).toISOString().slice(11, 16) + " UTC" : date(ts);

  return (
    <figure className={`window window-${size} w-${tone}`}
      aria-label={`Window from ${date(t.created_at)} to ${date(t.deadline)}: ${t.evidence.length} item${t.evidence.length === 1 ? "" : "s"} inside${late ? `, ${late} after the deadline` : ""}`}>
      <div className="w-plot">
        <div className="w-band">
          {open && <span className="w-elapsed" style={{ width: `${nowAt}%` }} />}
          <span className="w-cut" style={{ left: `${cut}%` }} title={`Challenges closed ${date(t.cutoff)}`} />
          {[...t.evidence].sort((a, b) => Number(used.has(a.id)) - Number(used.has(b.id))).map((e) => (
            <span key={e.id} className={`w-dot ${used.has(e.id) ? "is-cited" : ""}`} style={{ left: `${pos(e.at)}%` }} title={`${e.title}, ${date(e.at)}`} />
          ))}
          {open && now < t.deadline && <span className="w-now" style={{ left: `${nowAt}%` }} />}
        </div>
        <div className={`w-after ${late ? "has-late" : ""}`}>
          {late > 0 && Array.from({ length: Math.min(late, 4) }, (_, i) => <span key={i} className="w-dot is-late" style={{ left: `${30 + i * 18}%` }} />)}
        </div>
      </div>
      {size === "large" && (
        <figcaption className="w-axis">
          <span>Promised<b>{at(t.created_at, true)}</b></span>
          <span className="w-axis-cut" style={{ left: `${cutLabel}%` }}>Challenges close<b>{at(t.cutoff)}</b></span>
          <span className="w-axis-end">Deadline<b>{at(t.deadline)}</b></span>
          <span className="w-axis-late">{late ? `${late} published late, ignored` : "Late"}</span>
        </figcaption>
      )}
    </figure>
  );
}
