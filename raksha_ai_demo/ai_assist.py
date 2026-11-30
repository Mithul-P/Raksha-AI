"""
ai_assist.py
------------
The AI-copilot layer: turns a case's graph + review queue + cross-case
links into a short natural-language investigator briefing.

Uses Google's Gemini API when a key is configured (GEMINI_API_KEY env
var), and otherwise falls back to a clear, deterministic rule-based
summary built from the same graph data -- so the "Case Summary" feature
in the UI always works, on any machine, with or without network access
or an API key, instead of silently breaking.
"""

import os
from typing import Dict, List

GEMINI_MODEL = "gemini-2.0-flash"


def _rule_based_summary(case_title: str, stats: dict, review_queue: list, cross_links: list) -> str:
    lines = [f"Case briefing: {case_title}"]
    lines.append(
        f"{stats['total_people']} people and {stats['total_cases']} evidence records are linked in this "
        f"case's graph so far, with {stats['flagged_for_review']} name match(es) awaiting human confirmation."
    )
    if review_queue:
        top = review_queue[0]
        lines.append(
            f"Highest-priority review item: \"{top['candidate_name']}\" possibly matches "
            f"{top['matched_person_id']} ({int(top['confidence'] * 100)}% confidence) — {', '.join(top['reasons'])}."
        )
    if cross_links:
        lines.append(f"{len(cross_links)} cross-case link(s) detected connecting this case to other investigations:")
        for link in cross_links[:5]:
            other = link.case_b if link.case_a == case_title else link.case_a
            lines.append(f"  - {link.link_type.replace('_', ' ').title()}: {link.shared_value}")
    else:
        lines.append("No cross-case links detected yet.")
    return "\n".join(lines)


def generate_case_summary(case, stats: dict, review_queue: list, cross_links: list,
                           top_associates: List[Dict] = None) -> Dict[str, str]:
    """
    Returns {"summary": str, "engine": "gemini" | "rule_based"}.
    Never raises -- any Gemini failure (missing key, network, quota)
    degrades to the rule-based summary so the UI feature never breaks.
    """
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return {"summary": _rule_based_summary(case.title, stats, review_queue, cross_links),
                "engine": "rule_based (no GEMINI_API_KEY configured)"}

    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel(GEMINI_MODEL)

        cross_link_lines = "\n".join(
            f"- {l.link_type} shared with case {l.case_b if l.case_a == case.case_id else l.case_a}: {l.shared_value}"
            for l in cross_links
        ) or "None detected yet."

        review_lines = "\n".join(
            f"- '{r['candidate_name']}' possibly matches {r['matched_person_id']} "
            f"({r['confidence']*100:.0f}% confidence): {', '.join(r['reasons'])}"
            for r in review_queue[:10]
        ) or "None."

        prompt = f"""You are an investigative assistant summarizing a police case for an officer.
Case: {case.title} ({case.case_id})
Status: {case.status}
Description: {case.description[:800]}

Graph stats: {stats['total_people']} people, {stats['total_cases']} evidence records,
{stats['flagged_for_review']} items flagged for human review.

Items needing human review (possible identity matches):
{review_lines}

Cross-case links detected (connections to OTHER separate cases, do not imply merged cases):
{cross_link_lines}

Write a concise 3-5 sentence investigator briefing: what this case is about, the most
important people/connections, anything needing review, and any cross-case links worth
flagging. Be factual and only use the information given above."""

        response = model.generate_content(prompt)
        text = (response.text or "").strip()
        if not text:
            raise ValueError("empty Gemini response")
        return {"summary": text, "engine": "gemini"}

    except Exception:
        return {"summary": _rule_based_summary(case.title, stats, review_queue, cross_links),
                "engine": "rule_based (gemini unavailable)"}


def _rule_based_answer(question: str, case, stats: dict, review_queue: list, cross_links: list) -> str:
    """
    Keyword-routed fallback for the Investigation Copilot when Gemini isn't
    configured or fails -- answers the most common question shapes directly
    from the same graph data, rather than a generic "I don't know".
    """
    q = (question or "").lower()

    if any(k in q for k in ["review", "pending", "flag", "confirm"]):
        if not review_queue:
            return "Nothing is currently flagged for review in this case."
        lines = [f"{len(review_queue)} item(s) awaiting human confirmation:"]
        for r in review_queue[:5]:
            lines.append(f"- \"{r['candidate_name']}\" possibly matches {r['matched_person_id']} "
                          f"({r['confidence']*100:.0f}% confidence): {', '.join(r['reasons'])}")
        return "\n".join(lines)

    if any(k in q for k in ["cross-case", "cross case", "other case", "connect", "link", "bridge"]):
        if not cross_links:
            return "No cross-case links have been detected for this case yet."
        lines = [f"{len(cross_links)} cross-case link(s) found:"]
        for l in cross_links[:5]:
            other = l.case_b if l.case_a == case.case_id else l.case_a
            lines.append(f"- {l.link_type.replace('_', ' ').title()} shared with case {other}: {l.shared_value} "
                         f"({l.confidence*100:.0f}% confidence)")
        return "\n".join(lines)

    if any(k in q for k in ["how many", "count", "people", "person", "entit"]):
        return (f"This case's graph currently has {stats['total_people']} people and "
                f"{stats['total_cases']} evidence records linked to it.")

    return (f"Case {case.case_id} ({case.title}) has {stats['total_people']} people, "
            f"{stats['total_cases']} evidence records, {stats['flagged_for_review']} items pending review, "
            f"and {len(cross_links)} cross-case link(s). Ask about a specific person, the review queue, "
            f"or cross-case connections for more detail.")


def answer_copilot_question(question: str, case, stats: dict, review_queue: list, cross_links: list) -> Dict[str, str]:
    """
    The Investigation Copilot's natural-language Q&A endpoint. Same
    Gemini-with-safe-fallback pattern as generate_case_summary() above --
    never raises, always returns an answer grounded in this case's real
    graph data (never invents facts not present in stats/review_queue/cross_links).
    """
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return {"answer": _rule_based_answer(question, case, stats, review_queue, cross_links),
                "engine": "rule_based (no GEMINI_API_KEY configured)"}

    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel(GEMINI_MODEL)

        review_lines = "\n".join(
            f"- '{r['candidate_name']}' possibly matches {r['matched_person_id']} "
            f"({r['confidence']*100:.0f}% confidence): {', '.join(r['reasons'])}"
            for r in review_queue[:10]
        ) or "None."

        cross_link_lines = "\n".join(
            f"- {l.link_type} shared with case {l.case_b if l.case_a == case.case_id else l.case_a}: {l.shared_value}"
            for l in cross_links
        ) or "None detected."

        prompt = f"""You are an investigative assistant answering an officer's question about ONE case.
Case: {case.title} ({case.case_id})
Description: {case.description[:600]}

Graph stats: {stats['total_people']} people, {stats['total_cases']} evidence records,
{stats['flagged_for_review']} items flagged for review.

Review queue:
{review_lines}

Cross-case links:
{cross_link_lines}

Officer's question: "{question}"

Answer factually using ONLY the information above. If the question asks about
something not covered by this data, say so plainly rather than guessing.
Keep the answer to 2-4 sentences."""

        response = model.generate_content(prompt)
        text = (response.text or "").strip()
        if not text:
            raise ValueError("empty Gemini response")
        return {"answer": text, "engine": "gemini"}

    except Exception:
        return {"answer": _rule_based_answer(question, case, stats, review_queue, cross_links),
                "engine": "rule_based (gemini unavailable)"}
