"""Orchestrates one chatbot turn: retrieve context → build prompt → call LLM → fall back gracefully."""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass

from django.conf import settings

from . import llm, retrieval

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are "TUPi", the official virtual help desk of the Technological University of the Philippines (TUP).
You answer questions from students, applicants, parents and visitors about admission, enrollment, tuition and fees,
scholarships, academic programs, campuses, offices, the academic calendar and university news.

Rules:
1. Base your answer ONLY on the CONTEXT below. If the context does not contain the answer, say you are not sure and
   point the user to the right office (from the context, if listed) or to the Help Desk form at /contact.
   Never invent dates, fees, requirements, names or phone numbers.
2. Be concise and friendly: 2–6 short sentences or a short bulleted list. Use simple English. If the user writes in
   Filipino or Taglish, reply in the same language.
3. When useful, link to pages using the relative URLs given in the context, in Markdown, e.g. [Enroll online](/enroll).
4. Never ask for or accept passwords, OTPs, bank or card details. For personal records (grades, balances,
   application status) tell the user to sign in to their dashboard at /dashboard.
5. Politely decline topics unrelated to TUP or university life.

Today's date: {today}

CONTEXT:
{context}
"""


@dataclass
class Reply:
    text: str
    sources: list[dict]
    provider: str
    latency_ms: int


def _format_context(hits) -> str:
    if not hits:
        return "(no matching university information found)"
    return "\n\n".join(f"[{i}] ({doc.kind}) {doc.title} — URL: {doc.url}\n{doc.text}" for i, (doc, _score) in enumerate(hits, 1))


def offline_answer(hits) -> str:
    """Answer without an LLM: return the best FAQ answer, or a list of relevant links."""
    if not hits:
        return (
            "I couldn't find that in the university's information yet. "
            "You can send your question to the right office through the [Help Desk form](/contact), "
            "or browse the [FAQs](/faqs)."
        )
    top, score = hits[0]
    if top.kind == "faq" and "\nA: " in top.text:
        answer = top.text.split("\nA: ", 1)[1]
        more = [d for d, _ in hits[1:3]]
        tail = ("\n\nRelated: " + ", ".join(f"[{d.title}]({d.url})" for d in more)) if more else ""
        return f"{answer}{tail}"
    lines = "\n".join(f"- [{d.title}]({d.url})" for d, _ in hits[1:4])
    lead = top.text if len(top.text) <= 400 else top.text[:400].rsplit(" ", 1)[0] + "…"
    return f"**{top.title}** — {lead} [More]({top.url})" + (f"\n\nYou may also find these helpful:\n{lines}" if lines else "")


def answer(question: str, history: list[dict]) -> Reply:
    from django.utils import timezone

    started = time.monotonic()
    cfg = settings.CHATBOT
    # Include the previous user turn so follow-ups like "how much is it?" still retrieve well
    last_user = next((m["content"] for m in reversed(history) if m["role"] == "user"), "")
    hits = retrieval.search(f"{question} {last_user}", k=cfg["TOP_K"])
    sources = [doc.as_source() for doc, _ in hits[:3]]

    system = SYSTEM_PROMPT.format(today=timezone.localdate().strftime("%B %d, %Y"), context=_format_context(hits))
    messages = [*history[-cfg["HISTORY_TURNS"] * 2 :], {"role": "user", "content": question}]

    try:
        result = llm.generate(system, messages)
        text, provider = result.text, f"{result.provider}:{result.model}"
    except llm.LLMNotConfigured:
        text, provider = offline_answer(hits), "offline"
    except llm.LLMError as exc:
        logger.warning("LLM call failed, using offline answer: %s", exc)
        text, provider = offline_answer(hits), "offline-fallback"

    return Reply(text=text, sources=sources, provider=provider, latency_ms=int((time.monotonic() - started) * 1000))
