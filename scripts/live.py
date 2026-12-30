"""Troth live run on studio-dev, against real GitHub.

  setup     deploy (or reuse runs/live.json) with a 60 s minimum lead, so troths can be resolved live
  vague     a vague promise is refused at creation by the validators' checkability test
  silent    a promise about a dormant repo (ethereum/mist): nothing in the window -> broken, no model asked
  own       four promises about this project's own repo, kept honestly or not by real releases:
              A  "release v0.3.0 before the deadline"   -> we publish v0.3.0 in time, then edit its notes
                                                            after the deadline              -> still kept
              B  "release v1.0.0 announcing mainnet"     -> only v0.3.0 is in the window    -> broken (judged)
              C  "release v0.4.0 before the deadline"    -> we publish v0.4.0 too late      -> broken (late)
              D  "release v0.1.0 before the deadline"    -> v0.1.0 is older than the promise; we edit its
                                                            notes inside the window         -> broken
  busy      a promise about vitejs/vite's real releases, to read a page of long release notes
            Publishing uses `gh release create` on moltaphet/Troth.

Keys live in .env (git-ignored): TROTH_DEMO_KEY (promiser), TROTH_CHALLENGER_KEY. State in runs/live.json.
"""
import json
import pathlib
import subprocess
import sys
import time

from genlayer_py import create_account

from studio import GEN, Studio

ROOT = pathlib.Path(__file__).resolve().parent.parent
STATE = ROOT / "runs" / "live.json"
ENV = ROOT / ".env"
NETWORK = "studio-dev"
OWN_REPO = "moltaphet/Troth"

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print("CHECK", name, "PASS" if ok else "FAIL", detail, flush=True)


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


def refused(fn, args, value, want: str) -> bool:
    tx = s.retry(lambda: s.c.write_contract(account=promiser, address=s.address, function_name=fn, args=args,
                                            value=value, fees=s.fees_generic()))
    r = s.c.wait_for_transaction_receipt(transaction_hash=tx, wait_until="decided", interval=10000, retries=180)
    text = json.dumps(r, default=str)
    print(" ", fn, tx, flush=True)
    return want in text or any(want in str(v) for v in _decoded(r))


def _decoded(obj):
    """Base64 strings in a receipt, decoded, to find the contract's error text."""
    import base64
    out, stack = [], [obj]
    while stack:
        v = stack.pop()
        if isinstance(v, dict):
            stack += list(v.values())
        elif isinstance(v, list):
            stack += v
        elif isinstance(v, str) and len(v) >= 8:
            try:
                out.append(base64.b64decode(v, validate=True).decode("utf-8", "ignore"))
            except Exception:
                pass
    return out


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
        state["contract"] = s.deploy((ROOT / "contracts" / "troth.py").read_text(), [60])
        save()
    print("contract", state["contract"], "promiser", promiser.address, "challenger", challenger.address)
    print("stats", s.view("stats"))


def phase_vague():
    ensure_funds()
    t = now()
    ok = refused("make_troth", ["We will make great progress and share big news with the community soon.",
                                json.dumps([{"type": "github", "repo": OWN_REPO}]), t + 3600, t + 1800, 2], GEN,
                 "not objectively checkable")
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
    a, _ = make(f"A GitHub release tagged v0.3.0 is published in {OWN_REPO} before the deadline.", src, 600, 300)
    b, _ = make(f"A GitHub release tagged v1.0.0 whose notes announce mainnet is published in {OWN_REPO} before the deadline.",
                src, 600, 300)
    check("own: troths A and B made", a > 0 and b > 0)
    s.send(challenger, "challenge", [a], value=GEN)
    s.send(challenger, "challenge", [b], value=GEN)
    time.sleep(30)
    gh_release("v0.3.0", "Evidence is dated by GitHub's publish time, read page by page, and never crowded out by other releases.")
    d, _ = make(f"A GitHub release tagged v0.1.0 is published in {OWN_REPO} before the deadline.", src, 300, 150)
    gh_edit("v0.1.0", "First public release of Troth: staked promises judged by GenLayer validators. (Notes edited for the live test.)")
    c, _ = make(f"A GitHub release tagged v0.4.0 is published in {OWN_REPO} before the deadline.", src, 180, 90)
    check("own: troth C made", c > 0)
    state["own"] = {"kept": a, "judged": b, "late": c, "old": d}
    save()
    td = resolve(d)
    check("D: broken, editing an old release does not make it new",
          td["status"] == "BROKEN" and all("v0.1.0" not in e["id"] for e in td["evidence"]))
    s.until(int(s.view("get_troth", a)["deadline"]) + 5)
    gh_edit("v0.3.0", "Evidence is dated by GitHub's publish time, read page by page, and never crowded out by other releases. (Edited after the deadline.)")
    time.sleep(90)                       # past GitHub's cache, so validators see the edit
    ta = resolve(a)
    check("A: kept, citing v0.3.0 though its notes were edited after the deadline", ta["status"] == "KEPT" and any("release:v0.3.0" in u for u in ta["used"]))
    tb = resolve(b)
    check("B: broken by judgment (v0.3.0 is not v1.0.0)", tb["status"] == "BROKEN" and tb["llm"] is True)
    tc_deadline = int(s.view("get_troth", c)["deadline"])
    s.until(tc_deadline + 30)
    gh_release("v0.4.0", "Published after its troth's deadline on purpose.")
    time.sleep(240)                      # let GitHub's API include it, so the late filter is really tested
    tc = resolve(c)
    check("C: broken, the late v0.4.0 does not count",
          tc["status"] == "BROKEN" and tc["llm"] is False and tc["sources_seen"][0]["late"] >= 1,
          f"late={tc['sources_seen'][0]['late']}")
    phase_claim()


def phase_claim():
    """The payout is an external message that settles at finality, so wait for that and measure the
    contract: the promiser's own balance also moves with fees."""
    who = promiser.address
    owed, held = int(s.view("claimable_of", who.lower())), s.balance(s.address)
    s.send(promiser, "claim", [], fees=lambda: s.fees_transfer([who]), wait="finalized")
    check("promiser claimed", s.view("claimable_of", who.lower()) == "0" and owed > 0, f"owed {owed / GEN} GEN")
    check("contract paid exactly what was owed", held - s.balance(s.address) == owed)


if __name__ == "__main__":
    phases = {"setup": phase_setup, "vague": phase_vague, "silent": phase_silent, "own": phase_own, "busy": phase_busy,
              "claim": phase_claim}
    for name in sys.argv[1:] or ["setup"]:
        print("==", name, flush=True)
        phases[name]()
    print(f"\n{sum(ok for _, ok in results)}/{len(results)} checks passed")
    for name, ok in results:
        print(" ", "PASS" if ok else "FAIL", name)
