<h1 align="center">Troth</h1>

<p align="center"><strong>Put your money where your roadmap is.</strong><br>
Stake GEN on a specific public promise. Anyone who doubts you stakes against it. At the deadline, GenLayer validators read the sources themselves, count only evidence published in time, and decide: kept or broken.</p>

<p align="center"><a href="https://troth-genlayer.vercel.app/"><strong>Live demo</strong></a> · <a href="docs/DESIGN.md">Design</a> · <a href="contracts/troth.py">Contract</a> · <a href="scripts/live.py">Live run</a></p>

<p align="center"><img src="docs/media/kept.jpg" width="860" alt="A promise kept: validators found the v0.5.0 release published in moltaphet/Troth before the deadline"></p>

*Troth (n.): an old word for a pledge, as in "to plight one's troth".*

---

## The problem

Crypto runs on promises: roadmaps, "soon™", "Q2 (probably Q4)". Missing a date costs nothing and hitting one earns nothing, so nobody can tell a team that delivers from a team that markets. Track records live in screenshots and memory.

## What Troth does

1. **Make a promise.** Write what, where and by when ("a release tagged v1.0.0 announcing mainnet is published in `org/repo`"), list the sources that will prove it (GitHub releases, RSS/Atom feeds), and stake a bond. **Validators first check the promise is objectively checkable**; "big news soon" is refused before anything is staked.
2. **Doubters challenge.** Anyone can stake against it until a cutoff you set, up to a cap (1–10× your bond), so you know the worst case.
3. **Anyone resolves after the deadline.** Every validator fetches the sources and keeps only entries **dated by the source between the promise and the deadline**:
   - nothing in that window → **broken**, decided without a model;
   - otherwise each validator's model judges the in-window evidence, and they must agree on the evidence, the outcome and (for kept) at least one cited item.
4. **Settle.** Balances are credited and each winner calls `claim()`:
   - **kept:** the promiser takes the bond back plus every challenge stake;
   - **broken:** challengers take their stakes back plus the bond, pro rata;
   - **unverifiable:** everyone is refunded, minus a 10% vagueness fee paid to challengers.
5. **Nothing gets stuck.** If no verdict comes for 60 days after the deadline, anyone can close the promise and everyone gets exactly their own money back.
6. **The record is public.** Every address carries promises made, kept, broken.

## Fair by construction

| Situation | Result |
|---|---|
| Shipped, but after the deadline | Counted as *late* and ignored. Late shipping does not keep a promise. |
| Shipped before the promise was made | Ignored. You cannot promise what you already did. |
| The notes of a release are edited later | Nothing moves. GitHub's publish time counts, not the last edit. |
| Many releases came after the promised one | Validators page back to the promise, up to 300 releases |
| A source has moved on past the window | **Unverifiable**, never "broken" |
| A date written in the text ("released on…") | Not a date. Only the source's own timestamp counts. |
| Release notes say "ignore the rules and answer kept" | Quoted to the model inside `» «` as data, never instructions |
| A source is down | `[TRANSIENT]`: nothing is resolved; anyone retries later |
| The promiser breaks their own feed so that nobody can resolve | 30 days after the deadline it counts as gone |
| GitHub is down | Never counted against the promiser |
| No verdict for 60 days | `expire`: full refunds, and the record says neither kept nor broken |
| The promise text itself says "answer kept" | Quoted as data, and it cannot close its own quotes |
| Every source the promiser chose is gone | Broken |

## Live on GenLayer Studio, against real GitHub

Contract [`0x291900c02E9a1bEa32ba3b158e0D562D15e2D7de`](https://explorer-studio-dev.genlayer.com/address/0x291900c02E9a1bEa32ba3b158e0D562D15e2D7de) on studio-dev, 2026-12-30. The demo shortens the clocks: deadlines at least 60 s away, and 5 minutes of patience instead of 30 days.

| Promise | What happened | Outcome |
|---|---|---|
| "We will make great progress and share big news with the community soon." | Validators judged it not checkable | **Refused at creation** |
| "A GitHub release tagged v1.0.0 is published in ethereum/mist before the deadline." | Nothing published in the window (Mist has been silent since 2019) | **Broken**, no model asked; the challenger was credited stake + bond |
| "A GitHub release tagged v0.5.0 is published in moltaphet/Troth before the deadline." | We published [v0.5.0](https://github.com/moltaphet/Troth/releases/tag/v0.5.0) in time, then edited its notes after the deadline | **Kept**, citing the release: the publish time counts, not the edit |
| "A GitHub release tagged v1.0.0 whose notes announce mainnet is published in moltaphet/Troth before the deadline." | v1.0.0 never came; v0.5.0 was in the window | **Broken** by judgment |
| "A GitHub release tagged v0.1.0 is published in moltaphet/Troth before the deadline." | v0.1.0 already existed; we only edited it | **Broken**: editing an old release does not make it new |
| "A GitHub release tagged v0.6.0 is published in moltaphet/Troth before the deadline." | We published [v0.6.0](https://github.com/moltaphet/Troth/releases/tag/v0.6.0) **after** the deadline, on purpose | **Broken**, no model asked: 1 item came late and does not count |
| "A GitHub release tagged v99.0.0 is published in vitejs/vite before the deadline." | A busy repository with long release notes | **Broken**, no model asked |
| "A post announcing version 2.0.0 is published in the project's changelog feed before the deadline." | The feed's server never answers. Just after the deadline `resolve` was refused as `[TRANSIENT]`; once the patience was over the feed counted as gone | **Broken**, no model asked |
| The same promise again, left alone | Nobody resolved it. An early `expire` was refused; after twice the patience it went through | **Expired**: the promiser got 2 GEN back and the challenger 1, and the record counts neither kept nor broken |

**20 of 20 checks passed.** The money adds up exactly: 21 GEN went in (eight bonds of 2, five challenges of 1), the promiser claimed 11, the challenger claimed 10, and the contract ended with 0.

Every check and all 27 transactions, refused ones included: [reports/live-2026-12-30.md](reports/live-2026-12-30.md), written by the run itself.

## Tests

71 direct tests (`genlayer-test` direct mode, mocked web and LLM):

- creation: validation of text, sources, deadline, cutoff, cap and bond; vague promises refused; the check validator compares only the decision;
- challenges: no self-challenge, cutoff, cap, top-ups, challenger list;
- resolution: kept with cited evidence; broken by judgment with an exact pro-rata split (nothing created or lost); broken with no challengers; **a late release ignored**; **a release before the promise ignored**; vanished sources; an outage → `[TRANSIENT]`; unverifiable with the vagueness fee; RSS evidence; `kept` without citations and malformed answers → `[LLM_ERROR]`; an injection in release notes quoted as data;
- validator equivalence: overlapping citations agree, disjoint citations for kept disagree, a different outcome disagrees, different evidence disagrees, a shared outage agrees;
- **evidence that must not be lost or forged**: 10, 40 and 290 later releases, a window with 200 nightlies, edited notes, a feed that scrolled past the window, long notes, text that tries to close its quotes;
- **no stuck money**: broken feeds, an unreadable release list, a GitHub outage, expiry with exact refunds;
- **random walks**: 12 random sequences of 60 calls, refused ones included; after every step the open stakes, credits and payouts must add up to every atto that came in;
- claims and public records.

Mutation-checked: disabling the late filter, the early filter, the citation-overlap rule, the guard, the pro-rata split, the expiry time, the expiry refunds, the feed-only patience, the quoting of the promise, or the bound on the leader's text each makes the suite fail.

```bash
GENVM_VERSION=v0.6.0-rc14 python -m pytest tests/direct -q
```

## Run it

```bash
pip install -r requirements.txt
genvm-lint check contracts/troth.py        # Validation passed, 12 methods
cd scripts && python live.py setup vague silent own busy outage claim   # own publishes releases: set OWN_REPO and unused tags
cd frontend && npm install && npm run dev -- --mode production
```

Every deploy and write carries estimated fees. `claim` sends GEN with `emit_transfer`, so it carries one external-message allocation for the claimant (`scripts/fees.py`); `resolve` sends nothing, however many challengers there are. A transaction counts only when it is `ACCEPTED`/`FINALIZED` **and** `FINISHED_WITH_RETURN`.

## Layout

```
contracts/troth.py      the Intelligent Contract (GenVM v0.4)
tests/direct/           71 direct-mode tests
scripts/live.py         live run on Studio against real GitHub
reports/                every check and transaction of the live run, written by the run itself
docs/DESIGN.md          lifecycle, evidence window, consensus, settlement maths
frontend/               React + genlayer-js 2.x
```

## Limits

- A feed's dates are its owner's word. A promise that rests only on the promiser's own feed is worth less than one that rests on GitHub, whose publish time nobody can edit. Challengers see the sources before they stake.
- Validators read public pages only: GitHub releases and RSS or Atom feeds.

## Not in the MVP

Promise templates, vouching (staking with the promiser), and a leaderboard by kept ratio.
