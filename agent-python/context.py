import asyncio
import hashlib
import json
import re
import time
from copy import deepcopy
from typing import TypedDict

from langgraph.graph import StateGraph, START, END
from livekit.agents import llm, APIError
from provider import CHAT_CONNECT
from prompts import BASE, PROMPTS
from skill_gap_recommender import drill_text


class State(TypedDict, total=False):
    task: str
    focus: dict
    result: dict


class InterviewContext:
    """The only path from interview state to a model request."""

    def __init__(self, config, history, chair):
        self.config = config
        self.history = history
        self.chair = chair
        self.plan = None

    def snapshot(self, stage, focus):
        c = self.config
        if stage != "planner" and not self.plan:
            raise ValueError("Missing interview plan")
        if stage in ("intervention", "handback") and not focus["intervention"]["reason"]:
            raise ValueError("Missing intervention reason")
        return deepcopy({
            "stage": stage, "demo_coaching": bool(c.get("demo")),
            "job": {"title": c["title"], "jd": c["jd"]},
            "rubric": c["rubric"], "anchors": c["anchors"],
            "panel": c["panel"],
            "candidate": {k: c[k] for k in ("name", "email", "resume", "profile") if k in c},
            "plan": self.plan,
            "history": self.history,
            "questions_used": self.chair.used,
            "interventions_used": self.chair.hands,
            **focus,
        })


def normalized(text):
    return " ".join(re.sub(r"[^\w\s]", " ", text.casefold()).split())


FILLER = set("""what which when where how why would will should could have your yours their
they them yourself does this that into from with through using under give share describe
walk explain tell about actual example concrete specific scenario past first last exact
project used please approach decision choose choice mentioned earlier observed during
ensure make much system handle based case across there like take made experience""".split())


def concepts(text):
    text = normalized(text)
    for pattern, label in [
        (r"\b(?:recovery time(?: objective)?|time to recover|rto)\b", "recoverytime"),
        (r"\b(?:recovery point(?: objective)?|rpo)\b", "recoverypoint"),
        (r"\b(?:reconcile\w*|reconciliation)\b", "reconcile"),
        (r"\b(?:metric\w*|measur\w*|quantif\w*)\b", "measure"),
        (r"\b(?:test\w*|validat\w*|verif\w*|check\w*)\b", "verify"),
        (r"\b(?:spend\w*|cost\w*|expens\w*)\b", "cost"),
        (r"\b(?:duplicates?|deduplic\w*|dedup)\b", "dedup"),
    ]:
        text = re.sub(pattern, label, text)
    return {w.removesuffix("s") for w in text.split() if len(w)>3 and w not in FILLER}


def overlap(question, history):
    """Block shared evidence even if a new scenario or an extra clause was added."""
    words = concepts(question)
    for i,t in enumerate(history,1):
        for earlier in [t.get("raw_question") or t["question"], *t.get("clarifications", [])]:
            prior = concepts(earlier)
            common = prior & words
            if (len(common)>=3 or
                    (len(common)>=2 and len(common)>=.5*min(len(words),len(prior))) or
                    (common & {"recoverytime","recoverypoint"} and len(common)>=2)):
                return i
    return 0


def validate(stage, result, context):
    if not isinstance(result, dict):
        raise ValueError("Expected object")
    if stage == "planner":
        for p in context["panel"]:
            slots = result["topics"][p["id"]]
            if not isinstance(slots, list) or not slots or not all(isinstance(s, str) and s.strip() for s in slots):
                raise ValueError("Invalid quota plan")
            # Expand short outlines into distinct rubric probes without losing
            # any of the model's objectives or changing chair quotas.
            outline = slots.copy()
            for i in range(len(slots), p["quota"]):
                criterion = context["rubric"][i % len(context["rubric"])][0]
                probe = ["trade-offs", "a concrete example", "limitations", "failure recovery",
                         "testing", "measurement", "alternatives", "team impact"][i]
                slots.append(f"{outline[i % len(outline)]}: probe {probe} against {criterion}")
        if not isinstance(result.get("keyterms"), list) or not all(isinstance(t, str) for t in result["keyterms"]):
            raise ValueError("Invalid keyterms")
    elif stage in ("primary", "intervention", "handback", "clarify"):
        question = normalized(result["question"])
        prior = [q for t in context["history"] for q in
                 [t["question"], t.get("raw_question", ""), *t.get("clarifications", [])]]
        if not question or any(question == normalized(q) for q in prior):
            raise ValueError("Repeated or empty question")
    elif stage == "screen":
        if (result.get("decision") not in ("accept", "duplicate", "off_scope")
                or type(result.get("turn")) is not int or not isinstance(result.get("guidance"), str)
                or (result["decision"] == "accept" and result["turn"] != 0)):
            raise ValueError("Invalid screening decision")
    elif stage == "supervisor":
        if (not isinstance(result["raise_hand"], bool) or not isinstance(result["criticality"], (int, float))
                or not 0 <= result["criticality"] <= 1 or not result["reason"].strip()):
            raise ValueError("Invalid recommendation")
        if result["raise_hand"] and (not result["topic"].strip() or result["target"] not in
                [p["id"] for p in context["panel"] if p["id"] != context["active_persona"]["id"]]):
            raise ValueError("Invalid intervention")
    elif stage == "review":
        if not 1 <= int(result["criterion"]) <= len(context["rubric"]) or not 1 <= float(result["score"]) <= 5 or not result["feedback"].strip():
            raise ValueError("Invalid answer rating")
    elif stage == "evaluator":
        requested = context["target_turns"]
        plans = result["priorities"]
        if (not isinstance(plans,list) or not 1 <= len(plans) <= 3 or
                any(not isinstance(p,dict) or type(p.get("turn")) is not int for p in plans) or
                [p["turn"] for p in plans] != (requested or [0]*len(plans)) or
                any(not isinstance(p.get("steps"),list) or len(p["steps"])!=3 or
                    not all(isinstance(s,str) and s.strip() for s in p["steps"]) or
                    len({normalized(s) for s in p["steps"]})!=3 for p in plans)):
            raise ValueError("Invalid scorecard")
        if (not isinstance(result["drills"], list) or len(result["drills"]) != 7
                or not isinstance(result["highlights"], list) or len(result["highlights"]) != len(context["panel"])
                or not all(isinstance(h, str) and h.strip() for h in result["highlights"]+result["drills"])
                or len({normalized(drill_text(d)) for d in result["drills"]} - {""}) != 7
                or not isinstance(result["priorities"], list) or not result["priorities"]
                or not all(isinstance(p[k], str) and p[k].strip() for p in result["priorities"] for k in ("skill","why","study"))):
            raise ValueError("Invalid scorecard")


def workflow(model, shared, trace):
    async def generate(state):
        stage, focus = state["task"], state["focus"]
        rejected = []
        attempts = 2 if stage == "screen" else 3
        for attempt in range(1, attempts+1):
            snapshot = shared.snapshot(stage, focus)
            system = BASE + "\n" + PROMPTS[stage]
            if stage == "planner":
                shape = {p["id"]: [f"objective {i+1}" for i in range(p["quota"])] for p in snapshot["panel"]}
                system += "\nFill this exact topics object with concrete objectives: " + json.dumps(shape)
            if stage == "evaluator":
                system += f"\nExactly {len(snapshot['panel'])} highlights and seven drills. No numbering or markdown."
            if attempt > 1:
                system += "\nRetry. Check the exact JSON schema, counts, identifiers and earlier questions."
            if stage in ("primary", "intervention", "handback"):
                person = focus["active_persona"]
                slots = shared.plan["topics"][person["id"]]
                previous = {normalized(t.get("objective", "")) for t in snapshot["history"]}
                unused = [s for s in slots if normalized(s) not in previous]
                objective = (focus["intervention"]["topic"] if stage=="intervention" and attempt==1 else
                             (unused[attempt-1] if len(unused)>=attempt else "New evidence about " + person["skills"]))
                if rejected:
                    system += ("\nPrevious draft rejected. The intervention topic is now closed. "
                               "Use next_objective instead. Follow the newest guidance in rejected_drafts. "
                               "Choose a different technical decision within your expertise. "
                               "Do not return to the last example just because the learner repeats it.")
                snapshot.update(next_objective=objective, remaining_objectives=unused, rejected_drafts=rejected)
                snapshot["instruction"] = ("Generate a NEW single question for "+person["name"]+
                    ". Never copy a history question. Move to a different aspect if already asked. "
                    + ('The chair approved this coaching probe. Return {"hint":"brief tip","question":"new question?"}.'
                       if stage=="intervention" else 'Return {"question":"new question?"}.'))
            payload = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
            chat = llm.ChatContext()
            chat.add_message(role="system", content=system)
            chat.add_message(role="user", content=payload)
            started = time.monotonic()
            details = dict(turn=focus.get("focus_turn", 0), persona=focus.get("active_persona", {}).get("name"),
                           history=len(snapshot["history"]), plan=bool(snapshot["plan"]), attempt=attempt,
                           context_chars=len(payload), prompt_version=hashlib.sha256(system.encode()).hexdigest()[:12])
            parts = []
            try:
                async with model.chat(chat_ctx=chat, conn_options=CHAT_CONNECT, response_format={'type':'json_object'}) as stream:
                    async for chunk in stream:
                        if chunk.id:
                            details["request_id"] = chunk.id
                        if chunk.usage:
                            u = chunk.usage
                            details.update(input=u.prompt_tokens, cached=u.prompt_cached_tokens,
                                           output=u.completion_tokens, source="Sarvam")
                        if chunk.delta and chunk.delta.content:
                            parts.append(chunk.delta.content)
                text = "".join(parts)
                result = json.loads(text[text.index("{"):text.rindex("}") + 1])
                validate(stage, result, snapshot)
                if stage == "screen":
                    details.update(action=result["decision"], source_turn=result["turn"])
                if stage in ("primary", "intervention", "handback"):
                    result["objective"] = objective
                    conflict = overlap(result["question"], snapshot["history"])
                    if conflict:
                        details.update(action="duplicate", source_turn=conflict)
                        rejected.append(dict(question=result["question"],turn=conflict,
                            guidance="Avoid ALL concepts from this question. Switch to another skill."))
                        raise ValueError("Question rejected by panel check")
                    details["generation_ms"] = round(1000*(time.monotonic()-started))
                    check = (await generate({"task": "screen", "focus": dict(
                        focus, next_objective=objective,
                        already_asked_including_skips=[t.get("raw_question") or t["question"] for t in snapshot["history"]],
                        proposed_question=result["question"])}))["result"]
                    if check["decision"] != "accept":
                        rejected.append(dict(question=result["question"], **check))
                        raise ValueError("Question rejected by panel check")
                return {"result": result}
            except asyncio.CancelledError:
                details["status"] = "cancelled"
                raise
            except APIError as exc:
                details.update(status="error", error=type(exc).__name__)
                raise
            except Exception as exc:
                details.update(status="retry" if attempt < attempts else "error", error=type(exc).__name__)
                if isinstance(exc, ValueError) and str(exc) in {
                    "Question rejected by panel check", "Expected object", "Invalid quota plan", "Invalid keyterms", "Repeated or empty question",
                    "Invalid recommendation", "Invalid intervention", "Invalid answer rating", "Invalid scorecard"
                }:
                    details["error"] = str(exc)
                if attempt == attempts:
                    raise
            finally:
                trace.emit(stage, model="sarvam-105b", ms=details.pop("generation_ms", round(1000*(time.monotonic()-started))), **details)

    graph = StateGraph(State)
    for stage in PROMPTS:
        graph.add_node(stage, generate)
        graph.add_edge(stage, END)
    graph.add_conditional_edges(START, lambda state: state["task"], list(PROMPTS))
    return graph.compile()
