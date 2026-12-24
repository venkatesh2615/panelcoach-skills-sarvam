import asyncio
import base64
import os
import sys
import time
from context import InterviewContext, workflow
from telemetry import Trace

from dotenv import load_dotenv
from livekit import agents, rtc
from livekit.agents import Agent, AgentSession
from livekit.agents.voice.room_io import RoomOptions
from livekit.plugins import sarvam
import httpx
from chair import Chair, reserve_question
from report import render
from answers import Draft

load_dotenv()
if sys.platform == 'win32':
    import truststore
    truststore.inject_into_ssl()

server = agents.AgentServer(port=8081, num_idle_processes=1)
TOPIC = 'interview_control'


class Listener(Agent):
    def __init__(self):
        super().__init__(instructions='Listen to the candidate.')

    async def on_user_turn_completed(self, turn_ctx, new_message):
        raise agents.StopResponse()


from skill_gap_recommender import grade, targets
from resources import enrich
from coaching import classify, translate


@server.rtc_session(agent_name='panelcoach')
async def interview(ctx: agents.JobContext):
    await ctx.connect()
    room = ctx.room
    try:
        await ctx.wait_for_participant(identity='candidate-' + room.name)
    except RuntimeError:
        ctx.shutdown()
        return
    endpoint = os.environ['CF_WORKER_URL'].rstrip('/') + '/api/agent/' + room.name
    headers = {'Authorization': 'Bearer ' + os.environ['AGENT_KEY']}
    trace = Trace(endpoint, headers)
    trace.emit("connected")
    try:
        await run_panel(ctx, endpoint, headers, trace)
    except Exception as exc:
        trace.emit("session", status="error", error=type(exc).__name__)
        # Stop the assigned job cleanly instead of redispatching a failed interview.
        try:
            import json
            await room.local_participant.publish_data(json.dumps(dict(type="STATUS_UPDATE",
                phase="The panel could not continue. Please contact your administrator.")), reliable=True, topic=TOPIC)
        finally:
            ctx.shutdown()
    finally:
        await trace.flush()
    ctx.shutdown()


async def run_panel(ctx, endpoint, headers, trace):
    import json
    room = ctx.room
    async with httpx.AsyncClient(timeout=60, headers=headers) as client:
        config = (await client.get(endpoint)).raise_for_status().json()
    panel = config['panel']
    if any('_' + p['lang'][:2] + '_' not in p['voice'] for p in panel):
        raise ValueError('Incompatible speaker')
    model = sarvam.LLM(model="sarvam-105b")
    queue = asyncio.Queue()
    turns, jobs, reviews = [], [], []
    chair = Chair(panel, demo=config.get("demo", False))
    ending = asyncio.Event()
    waiting = {}
    current = 0
    listening = False
    busy = False
    draft = Draft()
    last_activity = time.monotonic()

    shared = InterviewContext(config, turns, chair)
    graph = workflow(model, shared, trace)
    supervisors = []

    async def ask(task, **focus):
        state = await graph.ainvoke(dict(task=task, focus=focus))
        return state["result"]

    async def send(kind, **kwargs):
        await room.local_participant.publish_data(json.dumps(dict(type=kind, **kwargs)), reliable=True, topic=TOPIC)

    def request(action, source="button"):
        nonlocal busy
        if listening and not busy and not ending.is_set():
            busy = True
            trace.emit("command", turn=current, action=action, source=source)
            queue.put_nowait(action)

    @room.on('data_received')
    def control(packet: rtc.DataPacket):
        if packet.topic != TOPIC or not packet.participant or packet.participant.identity != 'candidate-' + room.name:
            return
        if packet.data == b'END':
            trace.emit("end_requested")
            ending.set()
            queue.put_nowait(None)
        for action in ("SUBMIT", "REPEAT", "CLARIFY", "SKIP"):
            if packet.data == f"{action}:{current}".encode():
                request(action)

    @room.on('participant_disconnected')
    def disconnected(participant):
        trace.emit('disconnected')
        if participant.disconnect_reason == rtc.DisconnectReason.CLIENT_INITIATED:
            ending.set()
            queue.put_nowait(None)
            return
        async def grace():
            await asyncio.sleep(60)
            if participant.identity not in room.remote_participants:
                queue.put_nowait(None)
        jobs.append(asyncio.create_task(grace()))

    await send('STATUS_UPDATE', phase='Planning')
    shared.plan = await ask("planner")
    trace.emit("roadmap", roadmap=shared.plan)
    tts = sarvam.TTS(model="bulbul:v4-flash", speaker=panel[0]['voice'], target_language_code=panel[0]['lang'])
    stt = sarvam.STTRealtime(model="saaras:v4", language=panel[0]['lang'], keyterms=shared.plan['keyterms'][:10])
    # Only the graph can ask the LLM. Session handles speech and the turn hook.
    session = AgentSession(stt=stt, tts=tts, vad=None, turn_detection="stt", preemptive_generation=False)
    audio_seconds = 0.0
    prompts = {}

    @stt.on("metrics_collected")
    def recognition(m):
        nonlocal audio_seconds
        audio_seconds += m.audio_duration

    @tts.on("metrics_collected")
    def synthesis(m):
        item = prompts.get(m.speech_id)
        if item:
            item.update(characters=m.characters_count, ms=round(m.duration*1000),
                        request_id=m.request_id, cancelled=m.cancelled, source="LiveKit")

    @session.on("error")
    def session_error(event):
        trace.emit("speech", status="error", error=type(event.error).__name__)

    await session.start(agent=Listener(), room=room, room_options=RoomOptions(close_on_disconnect=False, text_input=False))

    @session.on('user_input_transcribed')
    def transcript(ev):
        nonlocal last_activity
        if not listening or not ev.transcript.strip():
            return
        last_activity = time.monotonic()
        command = draft.update(ev.transcript, ev.is_final)
        if command:
            request(command, "voice")
        jobs.append(asyncio.create_task(send('TRANSCRIPT_UPDATE', turn=current,
            text=draft.text[-2500:], is_final=ev.is_final)))

    started = time.monotonic()

    async def supervise(n, person):
        snapshot = shared.snapshot("supervisor", dict(focus_turn=n, active_persona=person))
        decision, probability = await asyncio.gather(
            ask("supervisor", focus_turn=n, active_persona=person),
            asyncio.wait_for(classify(snapshot, trace), 3), return_exceptions=True)
        if isinstance(decision, BaseException):
            trace.emit("supervisor_unavailable",turn=n,status="error")
            return
        if isinstance(probability,float):
            # Prism weighs evidence, while the chair still enforces N+2, thresholds and quotas.
            decision["criticality"]=round(.7*decision["criticality"]+.3*probability,4)
        trace.emit("recommendation", turn=n, persona=person["name"], **{
            key: decision.get(key) for key in ("reason", "topic", "criticality", "target", "raise_hand")})
        if ending.is_set():
            return
        target = chair.approve(n, person["id"], decision, current)
        if target:
            trace.emit("approved", turn=current, source_turn=n, scheduled=current+1,
                       persona=target["name"], reason=decision["reason"], demo=chair.demo)
            await send("HAND_APPROVED", persona_id=target["id"], name=target["name"],
                       source_turn=n, due=current+1)

    async def review(n, person, answer):
        if answer == "[Skipped]":
            return dict(score=None, feedback="Skipped. No answer was available to evaluate.")
        try:
            item = await ask("review", focus_turn=n, active_persona=person)
            return dict(score=round(float(item["score"]), 1), criterion=int(item["criterion"])-1, feedback=item["feedback"])
        except Exception:
            return dict(score=None, feedback="Scoring unavailable. Review the transcript manually.")

    while not ending.is_set():
        n = len(turns) + 1
        if chair.demo and n-2 in waiting:
            await asyncio.wait([waiting[n-2]], timeout=4)
        if ending.is_set():
            break
        current = n
        person, topic = chair.choose(n)
        closing = person is None
        if closing:
            person = panel[-1]
            question = 'Before we finish, is there anything else you would like to add?'
        else:
            for decision in chair.rejected:
                trace.emit("chair", turn=n, action="Declined", reason=decision["reason"], target=decision["target"])
            chair.rejected.clear()
            trace.emit("chair", turn=n, action=chair.stage, persona=person["name"],
                       intervention=chair.intervention, used=dict(chair.used))
            try:
                result = await ask(chair.stage, active_persona=person, focus_turn=n, intervention=chair.intervention)
            except Exception:
                trace.emit("question_fallback", turn=n, status="error")
                result = dict(question=reserve_question(person, turns, chair.intervention if topic else None))
                if not result["question"]:
                    trace.emit("distinct_questions_exhausted", turn=n)
                    break
            question = result["question"]
            if topic:
                intro = {"en-IN":"Let me pitch in with one question. ", "hi-IN":"मैं एक सवाल पूछना चाहूँगा। ", "ta-IN":"நான் ஒரு கேள்வி கேட்க விரும்புகிறேன். "}
                hint = result.get("hint")
                if not isinstance(hint, str) or not hint.strip() or hint.strip().lower().startswith(("ask ", "probe ", "request ", "prompt ", "the candidate")):
                    hint = {"en-IN": "Try grounding your answer in one concrete example.",
                            "hi-IN": "एक ठोस उदाहरण देकर समझाएँ।",
                            "ta-IN": "ஒரு உதாரணத்துடன் விளக்குங்கள்."}[person["lang"]]
                question = intro[person["lang"]] + hint.strip() + " " + question
        if ending.is_set():
            break
        tts.update_options(speaker=person['voice'], target_language_code=person['lang'])
        draft = Draft()
        busy = False
        listening = True
        await send('PANEL_ACTIVE_SPEAKER', persona_id=person['id'], name=person['name'], is_intervention=bool(topic), question=question, turn=n)
        offset = max(0, int(time.time()-config['started']/1000))
        speech = session.say(question, allow_interruptions=True)
        prompts[speech.id] = dict(turn=n, model="bulbul:v4-flash", persona=person["name"],
                                  voice=person["voice"], characters=len(question), source="Submitted text")
        turns.append(dict(turn=n, id=person['id'], name=person['name'], question=question,
                          raw_question=question if closing else result["question"],
                          objective="" if closing else result.get("objective", ""),
                          answer=None, offset=offset, intervention=topic, stage="closing" if closing else chair.stage))
        trace.emit("question", turn=n, persona=person["name"], voice=person["voice"])
        spoken = question
        last_activity = time.monotonic()
        while True:
            try:
                action = await asyncio.wait_for(queue.get(), max(1, 300 - (time.monotonic()-last_activity)))
            except asyncio.TimeoutError:
                if time.monotonic()-last_activity < 300:
                    continue
                ending.set()
                trace.emit("idle_timeout", turn=n)
                action = None
            last_activity = time.monotonic()
            if action is None or ending.is_set():
                answer = draft.text or None
                if answer:
                    turns[-1]["partial_transcript"] = True
                break
            await send("COMMAND_PENDING", turn=n, action=action)
            if action == "SKIP":
                answer = "[Skipped]"
                break
            if action == "SUBMIT":
                # Allow in-flight audio to reach STT before locking this turn.
                await asyncio.sleep(.65)
                if draft.text and not draft.partial and session.user_state != "speaking":
                    answer = draft.text
                    break
                busy = False
                await send("TURN_READY", turn=n, message="Wait for your transcript, then submit again.")
                continue
            session.interrupt()
            if action == "CLARIFY":
                try:
                    simpler = await asyncio.wait_for(ask("clarify", focus_turn=n, active_persona=person,
                        current_question=spoken, draft=draft.text), timeout=8)
                    spoken = simpler["question"]
                    turns[-1].setdefault("clarifications", []).append(spoken)
                except Exception:
                    trace.emit("clarification_fallback", turn=n, status="error")
            if ending.is_set():
                continue
            trace.emit(action.lower(), turn=n, persona=person["name"])
            speech = session.say(spoken, allow_interruptions=True)
            prompts[speech.id] = dict(turn=n, model="bulbul:v4-flash", persona=person["name"],
                                      voice=person["voice"], characters=len(spoken), source="Submitted text")
            busy = False
            await send("TURN_READY", turn=n, question=spoken, message="Same question · Continue your answer")
        listening = False
        session.interrupt()
        if answer is None:
            break
        turns[-1].update(answer=answer, interrupted=speech.interrupted)
        trace.emit("answer", turn=n, skipped=answer=="[Skipped]", interrupted=speech.interrupted)
        if closing:
            turns[-1].update(score=None, feedback="Closing reflection, not scored.")
            break
        reviews.append(asyncio.create_task(review(n, person, answer)))
        if not ending.is_set() and len(panel) > 1 and answer != "[Skipped]":
            waiting[n] = asyncio.create_task(supervise(n, person))
            supervisors.append(waiting[n])

    if turns and turns[-1]["answer"] is None:
        # Keep the last prompt in shared history, without scoring it.
        turns = turns[:-1]
    ending.set()
    elapsed = time.monotonic() - started
    trace.emit("evaluating", turns=len(turns))
    await send('STATUS_UPDATE', phase='Evaluating')
    trace.emit("recognition", model="saaras:v4", seconds=round(audio_seconds or elapsed, 3),
               source="LiveKit" if audio_seconds else "Session duration")
    for item in prompts.values():
        trace.emit("synthesis", **item)
    # Once the learner finishes, only answer reviews contribute to the scorecard.
    for task in supervisors:
        if not task.done():
            task.cancel()
    await asyncio.gather(*supervisors, return_exceptions=True)
    for job in jobs:
        if not job.done():
            job.cancel()
    await asyncio.gather(*jobs, return_exceptions=True)
    assessed = [t for t in turns if t["stage"] != "closing"]
    for turn, item in zip(assessed, await asyncio.gather(*reviews), strict=True):
        turn.update(item)
    try:
        result = await asyncio.wait_for(ask("evaluator",target_turns=targets(turns)), timeout=28)
    except Exception:
        result = {}
        trace.emit("roadmap_fallback", status="error")
    report = grade(config, turns, result)
    previews, _ = await asyncio.gather(enrich(report,trace),translate(report,config.get("coachingLanguage"),trace))
    trace.emit('scorecard', verdict=report['verdict'], turns=len(turns))
    pdf = await asyncio.to_thread(render, config['title'], config['name'], report, previews)
    async with httpx.AsyncClient(timeout=60, headers=headers) as client:
        response = await client.post(endpoint, json=dict(report=report, pdf=base64.b64encode(pdf).decode()))
        response.raise_for_status()
    trace.emit("delivered", pdf_bytes=len(pdf))
    await trace.flush()
    await send('REPORT_READY', score=report['score'])
    await session.aclose()
    await model.aclose()


if __name__ == '__main__':
    agents.cli.run_app(server)
