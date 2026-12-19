"""
Lightweight retrieval for the help-desk chatbot (the "R" in RAG).

The knowledge base is the portal's own database: FAQs, published posts,
programs, offices, campuses, the active enrollment term and upcoming events.
Editing any of these in Django admin immediately changes what the bot knows
(after the short cache expires).

Scoring is a small BM25-style keyword ranker that runs on any database, so it
works in tests and on day one. For a larger corpus, swap `search()` for
pgvector embeddings — see the README "Upgrading retrieval" section.
"""
from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass

from django.core.cache import cache
from django.utils import timezone

CACHE_KEY = "chatbot:corpus:v1"
CACHE_SECONDS = 300

STOPWORDS = set(
    """a an and are as at be by can do does for from how i if in is it me my of on or so
    the to what when where which who why will with you your we our there this that
    ano ang ba ng sa mga po paano saan kailan na at ko ako kayo ka""".split()
)
TOKEN_RE = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> list[str]:
    tokens = []
    for tok in TOKEN_RE.findall(text.lower()):
        if tok in STOPWORDS or len(tok) < 2:
            continue
        tokens.append(stem(tok))
    return tokens


def stem(tok: str) -> str:
    """Tiny suffix stripper: enrollments/enrolling/enrolled -> enrol, transferees -> transferee."""
    if len(tok) > 5 and tok.endswith("sses"):
        tok = tok[:-2]
    elif len(tok) > 4 and tok.endswith("ies"):
        tok = tok[:-3] + "y"
    elif len(tok) > 3 and tok.endswith("s") and not tok.endswith("ss"):
        tok = tok[:-1]
    for suffix in ("ment", "ing", "ed"):
        if len(tok) > len(suffix) + 3 and tok.endswith(suffix):
            tok = tok[: -len(suffix)]
            break
    return tok.replace("enroll", "enrol")


@dataclass
class Doc:
    kind: str
    title: str
    text: str
    url: str
    boost: float = 1.0

    def as_source(self) -> dict:
        return {"kind": self.kind, "title": self.title, "url": self.url}


def build_corpus() -> list[Doc]:
    from apps.content.models import FAQ, Campus, Event, Office, Post, Program
    from apps.enrollment.models import AcademicTerm

    docs: list[Doc] = []
    for f in FAQ.objects.filter(is_active=True):
        docs.append(Doc("faq", f.question, f"Q: {f.question}\nA: {f.answer}", f"/faqs#faq-{f.id}", boost=1.4))
    for p in Post.objects.filter(is_published=True, published_at__lte=timezone.now()).order_by("-published_at")[:150]:
        docs.append(
            Doc(p.get_category_display().lower(), p.title, f"{p.title} ({p.published_at:%B %d, %Y}). {p.excerpt or p.body[:600]}", f"/news/{p.slug}")
        )
    for pr in Program.objects.select_related("college"):
        docs.append(
            Doc(
                "program",
                pr.name,
                f"{pr.name} ({pr.code}), {pr.get_level_display()} program, {pr.duration_years} years, offered by {pr.college.name}. "
                f"{'Open' if pr.is_open_for_enrollment else 'Not open'} for enrollment. {pr.description}",
                f"/academics/{pr.college.slug}",
            )
        )
    for o in Office.objects.all():
        docs.append(
            Doc("office", o.name, f"{o.name}: {o.description} Email: {o.email or 'n/a'}. Phone: {o.phone or 'n/a'}. Location: {o.location or 'n/a'}.", "/offices")
        )
    for c in Campus.objects.all():
        docs.append(Doc("campus", c.name, f"{c.name} ({c.code}). Address: {c.address}. Email: {c.email}. Website: {c.website}. {c.description}", "/campuses"))
    term = AcademicTerm.objects.filter(is_active=True).first()
    if term:
        text = (
            f"Active term: {term}. Online enrollment opens {term.enrollment_opens:%B %d, %Y} "
            f"and closes {term.enrollment_closes:%B %d, %Y}. "
        )
        if term.classes_start:
            text += f"Classes start {term.classes_start:%B %d, %Y}. "
        text += f"Maximum load: {term.max_units} units. Enroll online at /enroll after creating an account."
        docs.append(Doc("enrollment", f"Enrollment for {term}", text, "/enroll", boost=1.3))
    for e in Event.objects.filter(starts_on__gte=timezone.localdate()).order_by("starts_on")[:40]:
        when = f"{e.starts_on:%B %d, %Y}" + (f" to {e.ends_on:%B %d, %Y}" if e.ends_on else "")
        docs.append(Doc("calendar", e.title, f"{e.title} ({e.get_kind_display()}): {when}. {e.description}", "/calendar"))
    return docs


def _index() -> tuple[list[Doc], list[Counter], dict[str, int], float]:
    cached = cache.get(CACHE_KEY)
    if cached:
        return cached
    docs = build_corpus()
    tfs = [Counter(tokenize(f"{d.title} {d.title} {d.text}")) for d in docs]
    df: dict[str, int] = Counter()
    for tf in tfs:
        df.update(tf.keys())
    avgdl = (sum(sum(tf.values()) for tf in tfs) / len(tfs)) if tfs else 1.0
    result = (docs, tfs, dict(df), avgdl)
    cache.set(CACHE_KEY, result, CACHE_SECONDS)
    return result


def invalidate() -> None:
    cache.delete(CACHE_KEY)


def search(query: str, k: int = 5) -> list[tuple[Doc, float]]:
    docs, tfs, df, avgdl = _index()
    if not docs:
        return []
    q_terms = tokenize(query)
    n = len(docs)
    k1, b = 1.5, 0.75
    scored = []
    for doc, tf in zip(docs, tfs):
        dl = sum(tf.values()) or 1
        score = 0.0
        for t in q_terms:
            if t not in tf:
                continue
            idf = math.log(1 + (n - df[t] + 0.5) / (df[t] + 0.5))
            score += idf * (tf[t] * (k1 + 1)) / (tf[t] + k1 * (1 - b + b * dl / avgdl))
        if score > 0:
            scored.append((doc, score * doc.boost))
    scored.sort(key=lambda x: x[1], reverse=True)
    return scored[:k]
