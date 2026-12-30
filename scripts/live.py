"""Troth live run on studio-dev, against real GitHub.

  setup     deploy (or reuse runs/live.json) with a 60 s minimum lead and 5 minutes of patience
  vague     a vague promise is refused at creation by the validators' checkability test
  silent    a promise about a dormant repo (ethereum/mist): nothing in the window -> broken, no model asked
  own       four promises about this project's own repo, kept honestly or not by real releases:
              A  "release v0.5.0 before the deadline"   -> we publish v0.5.0 in time, then edit its notes
                                                            after the deadline              -> still kept
              B  "release v1.0.0 announcing mainnet"     -> only v0.5.0 is in the window    -> broken (judged)
              C  "release v0.6.0 before the deadline"    -> we publish v0.6.0 too late      -> broken (late)
              D  "release v0.1.0 before the deadline"    -> v0.1.0 is older than the promise; we edit its
                                                            notes inside the window         -> broken
  outage    two promises judged from a server that never answers: one is broken once the patience is over,
            the other is left alone and expires, refunding everyone
  claim     both sides withdraw, and the contract must end up empty
  busy      a promise about vitejs/vite's real releases, to read a page of long release notes
            Publishing uses `gh release create` on moltaphet/Troth.

Every step is written to reports/live-<date>.md. Keys live in .env (git-ignored): TROTH_DEMO_KEY (promiser), TROTH_CHALLENGER_KEY. State in runs/live.json.
"""
import json
import pathlib
import subprocess
import sys
import time

from genlayer_py import create_account

from report import log, render
from studio import GEN, Studio

ROOT = pathlib.Path(__file__).resolve().parent.parent
STATE = ROOT / "runs" / "live.json"
ENV = ROOT / ".env"
NETWORK = "studio-dev"
OWN_REPO = "moltaphet/Troth"
IN_TIME, LATE = "v0.5.0", "v0.6.0"           # real releases the `own` phase publishes: pick unused tags
PATIENCE = 300                               # production: 30 days
DEAD_FEED = "https://changelog.troth-genlayer.vercel.app/feed.xml"      # a server that never answers

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print("CHECK", name, "PASS" if ok else "FAIL", detail, flush=True)
    log("check", name=name, ok=bool(ok), detail=detail)


def key(name: str) -> str:
    lines = ENV.read_text().splitlines() if ENV.exists() else []
    for line in lines:
        if line.startswith(f"{name}="):
            return line.split("=", 1)[1].strip()
    k = create_account().key.hex()
    ENV.write_text("\n".join([*lines, f"{name}={k}"]) + "\n")
    return k


promiser = create_account(key("TROTH_DEMO_KEY"))
challenger = create_account(key("TROTH_CHALLENGER_KEY"))
state = json.loads(STATE.read_text()) if STATE.exists() else {}
s = Studio(NETWORK, promiser, state.get("contract"))


def save():
    STATE.parent.mkdir(exist_ok=True)
    STATE.write_text(json.dumps(state, indent=2))


def ensure_funds():
    for acct, need in ((promiser, 20 * GEN), (challenger, 10 * GEN)):
        if s.balance(acct.address) < need:
            s.fund(acct.address, need * 2)


def now() -> int:
    return int(s.view("get_time"))


def make(promise, sources, lead, cut, bond=2 * GEN, ratio=2):
    t = now()
    before = int(s.view("stats")["troths"])
    r = s.send(promiser, "make_troth", [promise, json.dumps(sources), t + lead, t + cut, ratio], value=bond)
    tid = int(s.view("stats")["troths"])
    return (tid if tid == before + 1 else 0), r


def resolve(tid):
    t = s.view("get_troth", tid)
    s.until(int(t["deadline"]) + 5)
    s.send(challenger, "resolve", [tid])
    t = s.view("get_troth", tid)
    print(f"  #{tid} {t['status']} llm={t['llm']}", flush=True)
    for src in t["sources_seen"]:
        print("   ", src, flush=True)
    for e in t["evidence"]:
        print("    evidence", e["id"], e["at"], flush=True)
    for r in t["reasons"]:
        print("    -", r, flush=True)
    return t


def phase_setup():
    ensure_funds()
    if not state.get("contract"):
        state["contract"] = s.deploy((ROOT / "contracts" / "troth.py").read_text(), [60, PATIENCE])
        save()
    print("contract", state["contract"], "promiser", promiser.address, "challenger", challenger.address)
    print("stats", s.view("stats"))


def phase_vague():
    ensure_funds()
    t = now()
    ok = s.refused(promiser, "make_troth", ["We will make great progress and share big news with the community soon.",
                                          json.dumps([{"type": "github", "repo": OWN_REPO}]), t + 3600, t + 1800, 2],
                   "not objectively checkable", GEN)
    check("vague promise refused at creation", ok)


def phase_silent():
    ensure_funds()
    tid, _ = make("A GitHub release tagged v1.0.0 is published in ethereum/mist before the deadline.",
                  [{"type": "github", "repo": "ethereum/mist"}], 240, 120)
    check("silent: troth made", tid > 0)
    s.send(challenger, "challenge", [tid], value=GEN)
    t = resolve(tid)
    check("silent: broken without a model", t["status"] == "BROKEN" and t["llm"] is False)
    check("silent: challenger credited stake + bond", s.view("claimable_of", challenger.address.lower()) == str(3 * GEN))
    state["silent"] = tid
    save()


def gh_release(tag: str, notes: str):
    subprocess.run(["gh", "release", "create", tag, "--repo", OWN_REPO, "--title", tag, "--notes", notes],
                   check=True, capture_output=True)
    print("  published", tag, flush=True)


def gh_edit(tag: str, notes: str):
    subprocess.run(["gh", "release", "edit", tag, "--repo", OWN_REPO, "--notes", notes], check=True, capture_output=True)
    print("  edited the notes of", tag, flush=True)


def phase_busy():
    ensure_funds()
    tid, _ = make("A GitHub release tagged v99.0.0 is published in vitejs/vite before the deadline.",
                  [{"type": "github", "repo": "vitejs/vite"}], 180, 90)
    t = resolve(tid)
    check("busy: a repository with long notes is read", t["status"] == "BROKEN" and t["sources_seen"][0]["status"] == "ok")


def phase_own():
    ensure_funds()
    src = [{"type": "github", "repo": OWN_REPO}]
    a, _ = make(f"A GitHub release tagged {IN_TIME} is published in {OWN_REPO} before the deadline.", src, 600, 300)
    b, _ = make(f"A GitHub release tagged v1.0.0 whose notes announce mainnet is published in {OWN_REPO} before the deadline.",
                src, 600, 300)
    check("own: troths A and B made", a > 0 and b > 0)
    s.send(challenger, "challenge", [a], value=GEN)
    s.send(challenger, "challenge", [b], value=GEN)
    time.sleep(30)
    gh_release(IN_TIME, "Stakes always have a way out: a dead feed counts as missing, and a troth nobody can resolve expires with full refunds.")
    d, _ = make(f"A GitHub release tagged v0.1.0 is published in {OWN_REPO} before the deadline.", src, 300, 150)
    gh_edit("v0.1.0", "First public release of Troth: staked promises judged by GenLayer validators. (Notes edited for the live test.)")
    c, _ = make(f"A GitHub release tagged {LATE} is published in {OWN_REPO} before the deadline.", src, 180, 90)
    check("own: troth C made", c > 0)
    state["own"] = {"kept": a, "judged": b, "late": c, "old": d}
    save()
    td = resolve(d)
    check("D: broken, editing an old release does not make it new",
          td["status"] == "BROKEN" and all("v0.1.0" not in e["id"] for e in td["evidence"]))
    s.until(int(s.view("get_troth", a)["deadline"]) + 5)
    gh_edit(IN_TIME, "Stakes always have a way out: a dead feed counts as missing, and a troth nobody can resolve expires with full refunds. (Edited after the deadline.)")
    time.sleep(90)                       # past GitHub's cache, so validators see the edit
    ta = resolve(a)
    check(f"A: kept, citing {IN_TIME} though its notes were edited after the deadline", ta["status"] == "KEPT" and any(f"release:{IN_TIME}" in u for u in ta["used"]))
    tb = resolve(b)
    check(f"B: broken by judgment ({IN_TIME} is not v1.0.0)", tb["status"] == "BROKEN" and tb["llm"] is True)
    tc_deadline = int(s.view("get_troth", c)["deadline"])
    s.until(tc_deadline + 30)
    gh_release(LATE, "Published after its troth's deadline on purpose.")
    time.sleep(240)                      # let GitHub's API include it, so the late filter is really tested
    tc = resolve(c)
    check(f"C: broken, the late {LATE} does not count",
          tc["status"] == "BROKEN" and tc["llm"] is False and tc["sources_seen"][0]["late"] >= 1,
          f"late={tc['sources_seen'][0]['late']}")


def phase_outage():
    """A promise judged from a server that never answers. Nobody's money may stay locked behind it."""
    ensure_funds()
    promise = "A post announcing version 2.0.0 is published in the project's changelog feed before the deadline."
    src = [{"type": "feed", "url": DEAD_FEED}]
    gone, _ = make(promise, src, 200, 150)
    stuck, _ = make(promise, src, 230, 200)
    check("outage: two troths made", gone > 0 and stuck > 0)
    s.send(challenger, "challenge", [gone], value=GEN)
    s.send(challenger, "challenge", [stuck], value=GEN)
    end = int(s.view("get_troth", gone)["deadline"])
    s.until(end + 5)
    if now() <= end + PATIENCE - 30:
        check("outage: just after the deadline nothing is decided", s.refused(challenger, "resolve", [gone], "[TRANSIENT]"))
    check("outage: it cannot expire early", s.refused(challenger, "expire", [stuck], "can expire"))
    s.until(end + PATIENCE)
    t = resolve(gone)
    check("outage: after the patience the dead feed counts as missing", t["status"] == "BROKEN" and t["llm"] is False
          and t["sources_seen"][0]["status"] == "missing", t["reasons"][:1])
    owed = {a.address: int(s.view("claimable_of", a.address.lower())) for a in (promiser, challenger)}
    s.until(int(s.view("get_troth", stuck)["deadline"]) + 2 * PATIENCE)
    s.send(challenger, "expire", [stuck])
    t = s.view("get_troth", stuck)
    back = [int(s.view("claimable_of", a.address.lower())) - owed[a.address] for a in (promiser, challenger)]
    check("expire: everyone gets exactly their own money back", t["status"] == "EXPIRED" and back == [2 * GEN, GEN],
          f"promiser {back[0] / GEN} GEN, challenger {back[1] / GEN} GEN")
    r = s.view("record", promiser.address)
    check("expire: the record counts it as neither kept nor broken", r["expired"] == 1 and
          r["made"] == r["kept"] + r["broken"] + r["unverifiable"] + r["expired"] + r["open"], r)
    state["outage"] = {"gone": gone, "stuck": stuck}
    save()


def phase_claim():
    """The payout is an external message that settles at finality, so wait for that and measure the
    contract: a claimant's own balance also moves with fees."""
    for acct, who in ((promiser, "promiser"), (challenger, "challenger")):
        owed, held = int(s.view("claimable_of", acct.address.lower())), s.balance(s.address)
        s.send(acct, "claim", [], fees=lambda: s.fees_transfer([acct.address]), wait="finalized")
        check(f"claim: the {who} is paid exactly what was owed", owed > 0 and held - s.balance(s.address) == owed
              and s.view("claimable_of", acct.address.lower()) == "0", f"{owed / GEN} GEN")
    st = s.view("stats")
    check("claim: every troth is settled and the contract is empty", st["troths"] == st["resolved"] and s.balance(s.address) == 0,
          f"{st['troths']} troths, {s.balance(s.address)} atto left")


if __name__ == "__main__":
    phases = {"setup": phase_setup, "vague": phase_vague, "silent": phase_silent, "own": phase_own, "busy": phase_busy,
              "outage": phase_outage, "claim": phase_claim}
    for name in sys.argv[1:] or ["setup"]:
        print("==", name, flush=True)
        log("phase", name=name)
        phases[name]()
    print(f"\n{sum(ok for _, ok in results)}/{len(results)} checks passed")
    for name, ok in results:
        print(" ", "PASS" if ok else "FAIL", name)
    print("report", render("Troth", state["contract"], "python live.py setup vague silent own busy outage claim"))
