"""Run with --live for a synthetic, billable Sarvam graph test."""
import asyncio
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from contextlib import asynccontextmanager

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))
from agent import sarvam
from chair import Chair, reserve_question
from context import InterviewContext, workflow, overlap

skipped = [dict(question="Walk me through a concrete failure scenario where your regional replication failed and how you measured recovery time and reconciliation?", answer="[Skipped]")]
assert overlap("When you ran a failover exercise, what was the measured recovery time and how did you verify reconciliation?", skipped)
assert overlap("Describe a past failover test with the exact recovery time observed, the reconciliation checks performed, and the cost impact.", skipped)
assert not overlap("Which access controls protect your replication keys?", skipped)
from prompts import PROMPTS


class Recorder:
    def __init__(self):
        self.events = []

    def emit(self, stage, **fields):
        self.events.append((stage, fields))
        print(stage, fields.get("input"), fields.get("output"), fields.get("error"))


class FakeModel:
    @asynccontextmanager
    async def chat(self, chat_ctx, response_format, conn_options):
        assert conn_options.max_retry == 0
        assert response_format == {'type':'json_object'}
        c = json.loads(chat_ctx.messages()[-1].text_content)
        assert c['job']['jd'].endswith("END") and c["candidate"]["resume"].endswith("END")
        assert c["candidate"]["email"] and len(c["anchors"]) == 5 and c["rubric"] and len(c["panel"]) == 3
        if c["stage"] == "planner":
            assert c["plan"] is None and not c["history"]
        else:
            assert c["plan"]["topics"]["p0"] and len(c["history"]) == len(history)
            assert all(t["question"] and t["answer"] and t["name"] for t in c["history"])
        if c["stage"] in ("handback", "intervention"):
            assert c["intervention"]["reason"] == "Check the consistency claim"
        outputs = dict(planner=dict(topics={f"p{i}":["storage"] for i in range(3)},keyterms=["SQL"]),
                       screen=dict(decision="accept",turn=0,guidance=""),
                       supervisor=dict(raise_hand=True, criticality=.96, target="p1", topic="consistency", reason="Check the consistency claim"),
                       review=dict(criterion=1, score=4, feedback="Give an example"),
                       evaluator=dict(priorities=[dict(turn=1,skill="SQL",why="Consistency",study="Read replicas",steps=["Study lag","Compare two replicas","Measure divergence"])],drills=[f"Test scenario {i}" for i in range(7)], highlights=["One","Two","Three"]))
        async def stream():
            data = outputs.get(c["stage"], dict(question=f"Question {len(history)+1}?"))
            if c["stage"]=="intervention":
                if not c["rejected_drafts"]:
                    data=dict(question="How do you guarantee consistent reads on a replica?")
                else:
                    assert c["rejected_drafts"][0]["turn"]==1
                    data=dict(question="Which alert would reveal replication lag?")
            if c["stage"]=="screen" and "consistent reads" in c["proposed_question"]:
                data=dict(decision="duplicate",turn=1,guidance="Ask about monitoring instead")
            yield SimpleNamespace(id="test", delta=SimpleNamespace(content=json.dumps(data)), usage=None)
        yield stream()


history = []


async def run(live):
    names = ["Ana", "Dev", "Mira"]
    panel = [dict(id=f"p{i}", name=name, role=role, skills=role, level=i+1, voice=voice, lang="en-IN", quota=5)
             for i,(name,role,voice) in enumerate(zip(names, ["Cloud architect","Database engineer","Engineering lead"],
                                               ["simran_en_customer","dev_en_conversational","ishita_en_customer"]))]
    suffix = "" if live else "a"*25000+"END"
    config = dict(title="Cloud architect",jd="Manage distributed systems."+suffix,panel=panel,
                  name="Sample",email="test@example.invalid",resume="Cloud engineer using SQL."+suffix,
                  rubric=[["Resilience",100]], anchors=["Poor","Basic","Good","Strong","Excellent"])
    chair = Chair(panel)
    trace = Recorder()
    shared = InterviewContext(config, history, chair)
    model = sarvam.LLM(model="sarvam-105b") if live else FakeModel()
    graph = workflow(model, shared, trace)

    async def ask(task, **focus):
        return (await graph.ainvoke(dict(task=task, focus=focus)))["result"]

    shared.plan = await ask("planner")
    for n in range(1,5):
        p, topic = chair.choose(n)
        assert p["id"] == ("p1" if n == 3 else "p0")
        try:
            result = await ask(chair.stage, active_persona=p, focus_turn=n, intervention=chair.intervention)
        except ValueError as exc:
            if not live or str(exc) not in ("Question rejected by panel check","Repeated or empty question"):
                raise
            # Exercise the same bounded reserve path as the deployed agent.
            print("Reserve question after screening retries",n)
            result = dict(question=reserve_question(p,history,chair.intervention if topic else None))
            assert result["question"] and all(result["question"]!=t["question"] for t in history)
        if live:
            print(n, chair.stage, result["question"])
        if not live and n==3:
            assert result["question"]=="Which alert would reveal replication lag?"
        answers=["Async replicas guarantee strong consistency.","I would measure replica lag using log positions.",
                 "I would route read-after-write requests to the primary.","We ran a failover exercise with a 30 second recovery target."]
        history.append(dict(turn=n,id=p["id"],name=p["name"],question=result["question"],answer=answers[n-1],
                            objective=result.get("objective","")))
        if n==1:
            await ask("clarify", active_persona=p, focus_turn=n, current_question=result["question"])
            await asyncio.gather(ask("supervisor",active_persona=p,focus_turn=n),ask("review",active_persona=p,focus_turn=n))
            chair.pending.append((3,dict(raise_hand=True,criticality=.95,target="p1",topic="replication",reason="Check the consistency claim")))
    history[0].update(score=3,criterion=0,feedback="Explain consistency guarantees")
    await ask("evaluator",target_turns=[1])
    assert set(PROMPTS) == {k for k,v in trace.events}
    if live:
        await model.aclose()


if __name__ == "__main__":
    asyncio.run(run("--live" in sys.argv))
