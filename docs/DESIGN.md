# Troth design

## 1. What it decides

Two questions, both answered by validators:

1. **At creation:** is this promise objectively checkable from its sources? If not, it is refused
   and nothing is staked.
2. **After the deadline:** was it kept, broken, or (rarely) unverifiable?

The second answer moves money between opposing parties, so evidence must be dated by the
source itself and fall inside the promise's window.

## 2. Lifecycle

```
make_troth (bond, validators check it is checkable) ──▶ OPEN
OPEN ──challenge (until cutoff, up to bond × ratio)──▶ OPEN
OPEN ──resolve (after deadline)──▶ KEPT | BROKEN | UNVERIFIABLE   (balances credited)
anyone with a balance ──claim──▶ GEN sent
```

| Rule | Why |
|---|---|
| Deadline at least `min_lead_seconds` after creation (1 day in production, 60 s in the demo) | No "promises" about the next minute |
| Cutoff after now and no later than the deadline | Challengers must commit before the outcome is visible |
| Challenge cap = bond × ratio (1–10), at most 50 challengers | The promiser knows the worst case; settlement stays bounded |
| The promiser cannot challenge their own troth | No self-dealing |
| Settlement credits balances; `claim()` withdraws | `resolve` sends nothing, so it needs no per-recipient fees however many challengers there are |

## 3. Evidence

| Source | Fetched by every validator | Date used |
|---|---|---|
| `github` | GitHub's releases API, back to the promise (up to 300 releases) | `published_at`, set by GitHub: editing the notes does not move it |
| `feed` | any RSS 2.0 or Atom URL (blog, changelog, status page) | `<published>` / `<pubDate>`, else `<updated>` |

Plain git tags are not evidence: their dates come from git, so a late tag could be backdated.

Each validator keeps only entries dated **inside `[created_at, deadline]`**:

- **after the deadline:** counted as `late`, never shown to the model. *Late shipping does not keep a promise.*
- **before creation:** ignored. *You cannot promise what you already did.*
- **undated:** skipped. A date written in the text is not a date.

Each kept entry becomes `{id: "<source>#<kind>:<tag or title>", at, kind, title, text}`. At most 40 per
source reach the model, those whose titles share most words with the promise first, so a promised
release is never crowded out by the releases around it. The first 8 keep up to 2,000 characters.

When a source has moved on so far that everything it still lists is newer than the deadline, the
window cannot be read: the outcome is `unverifiable`, never `broken`. Anyone can resolve right after
the deadline, so either side can prevent that.

Failure semantics: a 404 makes that source `missing`; if **every** source is missing the outcome is
`broken` (the promiser chose them). Any other failure is `[TRANSIENT]`: nothing is resolved. A feed that
still fails 30 days after the deadline counts as missing, so its owner cannot lock the stakes.

## 4. Deciding

1. **Guard (no model).** All sources missing, or no in-window evidence at all → `broken`.
2. **Judgment.** The model sees the promise, the window, the per-source counts and the in-window
   items (quoted inside `» «` as data) and answers
   `{"outcome": "kept|broken|unverifiable", "evidence_used": [ids], "reasons": [...]}`.
   Cited ids that are not in the evidence are dropped; `kept` with nothing cited is `[LLM_ERROR]`.

## 5. Validator equivalence

| | Rule |
|---|---|
| Creation check | `checkable` must match; the wording of issues is not compared |
| `sources` (status, in-window and late counts) | exactly equal |
| `evidence` (ids, dates, text) | exactly equal |
| `outcome`, `llm` | exactly equal |
| `evidence_used` | for `kept`: at least one id in common; otherwise not compared |
| `reasons` | exactly equal when no model was asked; otherwise not compared |

Leader errors: same `[EXPECTED]`/`[EXTERNAL]` text, any `[TRANSIENT]` pair, any `[LLM_ERROR]` pair.

## 6. Settlement (integer atto maths)

Let `B` be the bond, `sᵢ` each challenge stake and `S = Σsᵢ`.

| Outcome | Promiser | Challenger i |
|---|---|---|
| kept | `B + S` | 0 |
| broken, `S > 0` | rounding dust | `sᵢ + ⌊B·sᵢ/S⌋` |
| broken, nobody challenged | `B` (the record still says broken) | none |
| unverifiable | `B − fee` | `sᵢ + ⌊fee·sᵢ/S⌋`, `fee = 10%·B` if anyone challenged |

Credits always add up to `B + S`; nothing is created or lost (tested).

## 7. Records

`record(address)` returns troths made, kept, broken, unverifiable and still open, the ids made and
challenged, and the claimable balance: a public track record for teams and for the people who call them.

## 8. Not in the MVP

Promise templates, vouching (staking with the promiser), and a leaderboard by kept ratio.
