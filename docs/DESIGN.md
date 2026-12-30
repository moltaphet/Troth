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
OPEN ──expire (still unresolved, deadline + 2 × patience)──▶ EXPIRED   (everyone refunded)
anyone with a balance ──claim──▶ GEN sent
```

| Rule | Why |
|---|---|
| Deadline at least `min_lead_seconds` after creation (1 day in production, 60 s in the demo) | No "promises" about the next minute |
| Cutoff after now and no later than the deadline | Challengers must commit before the outcome is visible |
| Challenge cap = bond × ratio (1–10), at most 50 challengers | The promiser knows the worst case; settlement stays bounded |
| The promiser cannot challenge their own troth | No self-dealing |
| Patience: 30 days in production, 5 minutes in the demo | An outage gets time to end; a source its owner broke cannot lock the stakes |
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
`broken` (the promiser chose them). Any other failure is `[TRANSIENT]`: nothing is resolved, and anyone
can try again.

**Nobody can lock the stakes.** Three cases, all tested:

| What goes wrong | What happens |
|---|---|
| The promiser breaks a source: a feed answers with errors, grows past 8 MB, or its server disappears; a repository's release list grows past 8 MB | Once the patience after the deadline is over, that source counts as `missing` |
| GitHub itself is down or rate-limits validators | Never counted against the promiser; anyone keeps trying |
| Validators still cannot reach a verdict after twice the patience | Anyone calls `expire`: everyone gets exactly their own money back, no fee, and the record counts the promise as neither kept nor broken |

**Whose word a date is.** GitHub sets `published_at` itself. A feed's dates are its owner's word, and a
promiser who runs the feed can write any date in it. Challengers see the sources before they stake: a
troth that rests only on the promiser's own feed is worth less than one that rests on GitHub.

## 4. Deciding

1. **Guard (no model).** All sources missing, or no in-window evidence at all → `broken`.
2. **Judgment.** The model sees the promise, the window, the per-source counts and the in-window
   items (quoted inside `» «` as data; the promise is quoted the same way, and neither can close its
   quotes) and answers
   `{"outcome": "kept|broken|unverifiable", "evidence_used": [ids], "reasons": [...]}`.
   Cited ids that are not in the evidence are dropped; `kept` with nothing cited is `[LLM_ERROR]`.

## 5. Validator equivalence

| | Rule |
|---|---|
| Creation check | `checkable` must match; the issues are free text, at most 3 of 200 characters |
| `sources` (status, in-window and late counts) | exactly equal |
| `evidence` (ids, dates, text) | exactly equal |
| `outcome`, `llm` | exactly equal |
| `evidence_used` | for `kept`: at least one id in common; always a sorted list of ids from the agreed evidence |
| `reasons` | exactly equal when no model was asked; otherwise free text, at most 4 of 200 characters |

Leader errors: same `[EXPECTED]`/`[EXTERNAL]` text, any `[TRANSIENT]` pair, any `[LLM_ERROR]` pair.

## 6. Settlement (integer atto maths)

Let `B` be the bond, `sᵢ` each challenge stake and `S = Σsᵢ`.

| Outcome | Promiser | Challenger i |
|---|---|---|
| kept | `B + S` | 0 |
| broken, `S > 0` | rounding dust | `sᵢ + ⌊B·sᵢ/S⌋` |
| broken, nobody challenged | `B` (the record still says broken) | none |
| expired | `B` | `sᵢ` |
| unverifiable | `B − fee` | `sᵢ + ⌊fee·sᵢ/S⌋`, `fee = 10%·B` if anyone challenged |

Credits always add up to `B + S`; nothing is created or lost. The tests check this after every step of 12 random
walks over all calls, refused ones included, and then close and pay out whatever is left.

## 7. Records

`record(address)` returns troths made, kept, broken, unverifiable, expired and still open, the ids made and
challenged, and the claimable balance: a public track record for teams and for the people who call them.

## 8. Not in the MVP

Promise templates, vouching (staking with the promiser), and a leaderboard by kept ratio.
