"""Minimal context and evidence checks for spoken practice."""
import json
import re


def voice_context(config, locale):
    source = config.get("source") or {}
    turns = (config.get("evidence") or {}).get("turns") or []
    packet = {
        "agent": "tutor", "version": "panelcoach.tutor.v1", "task": "voice",
        "mode": source.get("kind") or "interview", "locale": locale,
        "phase": "practice", "rubricVersion": "practice.v1",
        "rubric": ["action", "reasoning", "verification"],
        "skill": config["skill"], "goal": config.get("goal"),
        "question": config.get("question"), "difficulty": config.get("difficulty"),
        "hints": config.get("hints", True),
        "dialogue": [
            {"ask": item["ask"], "lesson": item["lesson"]}
            for item in (config.get("dialogue") or [])[-4:]
            if isinstance(item, dict) and isinstance(item.get("ask"), str)
            and isinstance(item.get("lesson"), str)
            and max(len(item["ask"]), len(item["lesson"])) <= 1800
        ],
    }
    if source:
        packet["sourcePacket"] = {
            "kind": source["kind"], "version": source.get("version"),
            "title": source.get("title"), "chunks": source["chunks"][:4],
            "refs": [c["ref"] for c in source["chunks"]],
        }
    elif turns:
        packet["interview"] = config.get("interview")
        packet["turn"] = config.get("turn")
        packet["availableTurns"] = [t.get("turn", i) for i, t in enumerate(turns, 1)]
    while True:
        encoded = json.dumps(packet, ensure_ascii=False)
        if len(encoded.encode()) <= 18000:
            return encoded
        if len(packet["dialogue"]) > 1:
            packet["dialogue"].pop(0)
        elif source and len(packet["sourcePacket"]["chunks"]) > 1:
            packet["sourcePacket"]["chunks"].pop()
        elif packet["dialogue"]:
            packet["dialogue"].pop()
        else:
            raise ValueError("Choose a shorter voice exercise.")


def passages(source, query):
    chunks = source.get("chunks", [])
    query = query.strip().strip("[]").casefold()
    if not query:
        return []
    exact = [c for c in chunks if c["ref"].casefold() == query]
    if exact or re.fullmatch(r"p\.\d+(?:\.\d+)?|seg \d+|\d+:\d\d(?::\d\d)?", query):
        return exact[:3]
    words = [w for w in query.split() if len(w) >= 2]
    scored = [(sum(w in c["text"].casefold() for w in words), c) for c in chunks]
    return [c for score, c in sorted(scored, key=lambda item: -item[0]) if score][:3]


def page_match(source, page, quote):
    return source.get("kind") == "document" and len(quote.strip()) >= 8 and any(
        c["ref"].split(".")[:2] == ["p", str(page)] and quote in c["text"]
        for c in source["chunks"]
    )


def moment_match(source, seconds, label):
    return source.get("kind") == "video" and seconds >= 0 and any(
        c.get("startSec") == seconds and c["ref"] == label for c in source["chunks"]
    )
