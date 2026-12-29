"""Troth direct-mode test helpers (genlayer-test 0.30.x).

GitHub is mocked with the shape of its releases API (tag_name, name, body, published_at, updated_at),
30 to a page; a missing repo answers HTTP 404. Feeds can be Atom or
RSS 2.0 (<item> with an RFC 822 <pubDate>).
"""
import datetime
import json
import re

import pytest

CONTRACT = "contracts/troth.py"
T0 = int(datetime.datetime(2026, 12, 1, tzinfo=datetime.timezone.utc).timestamp())
DAY = 86_400
HOUR = 3_600
GEN = 10**18
REPO = "acme/protocol"
BLOG = "https://blog.acme.example/feed.xml"
PROMISE = "A GitHub release tagged v1.0.0 whose notes announce mainnet is published in acme/protocol before the deadline."
CHECK_MARK = r"(?s).*You review promises before money is staked on them.*"
JUDGE_MARK = r"(?s).*impartial judge of a staked public promise.*"
DEADLINE = T0 + 10 * DAY
CUTOFF = T0 + 5 * DAY


def iso(ts: int) -> str:
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def warp(vm, ts: int) -> None:
    import sys
    stamp = iso(ts)
    vm.warp(stamp)
    msg = sys.modules.get("genlayer.message")
    if msg is not None and isinstance(getattr(msg, "raw", None), dict):
        msg.raw["datetime"] = stamp


def atom(entries) -> str:
    body = "".join(
        f"<entry><id>tag:github.com,2008:{i}</id><title>{t}</title>"
        f"<updated>{iso(ts)}</updated><content type=\"html\">&lt;p&gt;{c}&lt;/p&gt;</content></entry>"
        for i, (ts, t, c) in enumerate(entries))
    return f'<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>x</title>{body}</feed>'


def rss(entries) -> str:
    items = "".join(
        f"<item><title>{t}</title><pubDate>{datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime('%a, %d %b %Y %H:%M:%S +0000')}</pubDate>"
        f"<description><![CDATA[<p>{c}</p>]]></description></item>" for ts, t, c in entries)
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>blog</title>{items}</channel></rss>'


def ok(text: str) -> dict:
    return {"status": 200, "body": text}


MISSING = {"status": 404, "body": "Not Found"}
DOWN = {"status": 502, "body": "bad gateway"}


def releases_json(entries) -> list:
    """entries: [(published_ts, tag, notes)] or [(published_ts, tag, notes, edited_ts)]."""
    return [{"tag_name": e[1], "name": e[1], "draft": False, "prerelease": False, "body": f"### Notes\n\n{e[2]}",
             "created_at": iso(e[0]), "published_at": iso(e[0]), "updated_at": iso(e[3] if len(e) > 3 else e[0])}
            for e in entries]


def mock_repo(vm, repo=REPO, releases=None) -> None:
    """GitHub's releases API, 30 a page, newest first."""
    base = rf"^https://api\.github\.com/repos/{re.escape(repo)}/releases\?per_page=30&page="
    if isinstance(releases, dict):
        vm.mock_web(base + r"\d+$", releases)
        return
    rows = releases_json(sorted(releases or [], key=lambda e: -e[0]))
    for page in range(1, 11):
        vm.mock_web(base + rf"{page}$", ok(json.dumps(rows[(page - 1) * 30: page * 30])))


def mock_feed(vm, url=BLOG, entries=None, resp=None) -> None:
    vm.mock_web(rf"^{re.escape(url)}$", resp if resp is not None else ok(rss(entries or [])))


def llm_json(obj) -> str:
    return json.dumps(json.dumps(obj))


def mock_check(vm, checkable=True, issues=()) -> None:
    vm.mock_llm(CHECK_MARK, llm_json({"checkable": checkable, "issues": list(issues)}))


def mock_outcome(vm, outcome, used=(), reasons=("test reason",)) -> None:
    vm.mock_llm(JUDGE_MARK, llm_json({"outcome": outcome, "evidence_used": list(used), "reasons": list(reasons)}))


def rel_id(title: str, repo=REPO, kind="release") -> str:
    return f"github:{repo}#{kind}:{title}"


def gh(repo=REPO) -> dict:
    return {"type": "github", "repo": repo}


def hexof(account) -> str:
    raw = getattr(account, "as_hex", None) or (account if isinstance(account, str) else "0x" + bytes(account).hex())
    return raw.lower()


@pytest.fixture
def contract(direct_vm, direct_deploy):
    direct_vm.warp(iso(T0))
    c = direct_deploy(CONTRACT, HOUR)          # demo floor: a deadline at least an hour away
    warp(direct_vm, T0)
    return c


def make(vm, contract, who, *, promise=PROMISE, sources=None, deadline=DEADLINE, cutoff=CUTOFF, ratio=3, bond=GEN,
         checkable=True, issues=()):
    vm.sender = who
    vm.value = bond
    mock_check(vm, checkable, issues)
    try:
        return contract.make_troth(promise, json.dumps(sources or [gh()]), deadline, cutoff, ratio)
    finally:
        vm.value = 0


def challenge(vm, contract, who, tid, amount=GEN):
    vm.sender = who
    vm.value = amount
    try:
        contract.challenge(tid)
    finally:
        vm.value = 0


def resolve_at(vm, contract, tid, ts=DEADLINE + HOUR):
    warp(vm, ts)
    return contract.resolve(tid)
