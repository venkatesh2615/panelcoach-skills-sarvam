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
from provider import panel_model, VOICE_CONNECT
import httpx
from chair import Chair, reserve_question
from report import render
from answers import Draft
from guardrails import inspect_user_input, sanitize_spoken_output
from token_factory import gemma4_verify_score, rank_jd_evidence
from tutor_lang import LANGUAGE_NAMES, detect_spoken_language, to_tts_lang, voice_for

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
    if room.name.startswith("tutor-"):
        from tutor_agent import run_tutor
        try:
            await run_tutor(ctx)
        finally:
            ctx.shutdown()
        return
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
    # The Worker validates speakers. Bulbul supports cross-language personas.
    model = panel_model()
    queue = asyncio.Queue()
    turns, jobs, reviews = [], [], []
    interview_mode = config.get("interviewMode")
    if interview_mode not in ("adaptive", "guided"):
        interview_mode = "adaptive"
    chair = Chair(panel, mode=interview_mode)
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

    async def emit_hud(kind, **kwargs):
        try:
            await send(kind, **kwargs)
        except Exception:
            pass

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
    await emit_hud('AGENT_TRACE', label='Planner · 105B', detail='Building interview roadmap & keyterms', tone='teal')
    shared.plan = await ask("planner")
    trace.emit("roadmap", roadmap=shared.plan)
    await emit_hud('AGENT_TRACE', label='Planner ready', detail=f"{len(shared.plan.get('keyterms', []))} domain keyterms loaded", tone='emerald')
    tts = sarvam.TTS(model="bulbul:v4-flash", speaker=panel[0]['voice'], target_language_code=to_tts_lang(panel[0]['lang']))
    stt = sarvam.STTRealtime(model="saaras:v4", language="auto", keyterms=shared.plan['keyterms'][:10])
    active_lang = to_tts_lang(panel[0].get("lang", "en-IN"))
    # Only the graph can ask the LLM. Session handles speech and the turn hook.
    session = AgentSession(conn_options=VOICE_CONNECT, stt=stt, tts=tts, vad=None, turn_detection="stt", preemptive_generation=False)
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
        nonlocal last_activity, active_lang
        if not listening or not ev.transcript.strip():
            return
        last_activity = time.monotonic()
        guarded = inspect_user_input(ev.transcript)
        if guarded["flags"]:
            trace.emit("guardrail", turn=current, scope="input", flags=guarded["flags"])
            jobs.append(asyncio.create_task(emit_hud("AGENT_TRACE", label="Guardrail", detail="Input sanitized (" + ", ".join(guarded["flags"]) + ")", tone="amber")))
        if ev.is_final:
            event_lang = getattr(ev, "language", None) or getattr(ev, "language_code", None)
            next_lang = detect_spoken_language(guarded["text"], event_lang, active_lang)
            if next_lang != active_lang:
                prev_lang = active_lang
                active_lang = next_lang
                trace.emit("language_switch", turn=current, from_lang=prev_lang, to_lang=active_lang, source="interview_room")
                jobs.append(asyncio.create_task(send('ACTIVE_LANGUAGE', lang=active_lang, label=LANGUAGE_NAMES.get(active_lang, active_lang))))
                jobs.append(asyncio.create_task(emit_hud("AGENT_TRACE", label="Language", detail=f"Switched to {LANGUAGE_NAMES.get(active_lang, active_lang)}", tone="teal")))
        command = draft.update(guarded["text"], ev.is_final)
        if command:
            request(command, "voice")
        jobs.append(asyncio.create_task(send('TRANSCRIPT_UPDATE', turn=current,
            text=draft.text[-2500:], is_final=ev.is_final, lang=active_lang)))

    started = time.monotonic()

    async def supervise(n, person):
        snapshot = shared.snapshot("supervisor", dict(focus_turn=n, active_persona=person))
        decision, probability = await asyncio.gather(
            ask("supervisor", focus_turn=n, active_persona=person),
            asyncio.wait_for(classify(snapshot, trace), 3), return_exceptions=True)
        if isinstance(decision, BaseException):
            trace.emit("supervisor_unavailable",turn=n,status="error")
            return
        supervisor_score = round(float(decision.get("criticality", 0)), 4)
        prism_prob = round(float(probability), 4) if isinstance(probability, float) else None
        if prism_prob is not None:
            # Prism weighs evidence, while the chair still enforces N+2, thresholds and quotas.
            decision["criticality"] = round(.7 * supervisor_score + .3 * prism_prob, 4)
        combined_score = round(float(decision.get("criticality", supervisor_score)), 4)
        trace.emit("recommendation", turn=n, persona=person["name"],
                   supervisor_score=supervisor_score, prism_probability=prism_prob,
                   combined_score=combined_score, threshold=Chair.THRESHOLD,
                   interview_mode=chair.mode, **{
            key: decision.get(key) for key in ("reason", "topic", "criticality", "target", "raise_hand")})
        await emit_hud("AGENT_TRACE", label=f"Supervisor + Prism · Q{n}",
                       detail=f"{supervisor_score:.2f}" + (f" + Prism {prism_prob:.2f}" if prism_prob is not None else "") + f" = {combined_score:.2f} (gate {Chair.THRESHOLD:.2f})",
                       tone="amber" if combined_score >= Chair.THRESHOLD else "slate")
        if ending.is_set():
            return
        target = chair.approve(n, person["id"], decision, current)
        if target:
            trace.emit("approved", turn=current, source_turn=n, scheduled=current+1,
                       persona=target["name"], reason=decision["reason"], demo=chair.demo,
                       interview_mode=chair.mode, supervisor_score=supervisor_score,
                       prism_probability=prism_prob, combined_score=combined_score,
                       threshold=Chair.THRESHOLD)
            await send("HAND_APPROVED", persona_id=target["id"], name=target["name"],
                       source_turn=n, due=current+1,
                       topic=decision.get("topic", ""), interview_mode=chair.mode,
                       supervisor_score=supervisor_score, prism_probability=prism_prob,
                       combined_score=combined_score, threshold=Chair.THRESHOLD)
            await emit_hud("COACHING_NUDGE",
                           text=f"Tip before Q{current+1}: {target['name']} is joining next — quantify one check or trade-off.",
                           tone="amber")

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
                result = await ask(chair.stage, active_persona=person, focus_turn=n, intervention=chair.intervention, reply_lang=active_lang)
            except Exception:
                trace.emit("question_fallback", turn=n, status="error")
                result = dict(question=reserve_question(person, turns, chair.intervention if topic else None))
                if not result["question"]:
                    trace.emit("distinct_questions_exhausted", turn=n)
                    break
            question = result["question"]
            if topic:
                lang = active_lang
                intro = {
                    "en-IN": "Let me pitch in with one question. ",
                    "hi-IN": "मैं एक सवाल पूछना चाहूँगा। ",
                    "ta-IN": "நான் ஒரு கேள்வி கேட்க விரும்புகிறேன். ",
                    "te-IN": "నేను ఒక ప్రశ్న అడగాలనుకుంటున్నాను. ",
                    "kn-IN": "ನಾನು ಒಂದು ಪ್ರಶ್ನೆ ಕೇಳಲು ಬಯಸುತ್ತೇನೆ. ",
                    "ml-IN": "ഞാൻ ഒരു ചോദ്യം ചോദിക്കാം. ",
                    "mr-IN": "मी एक प्रश्न विचारू इच्छितो. ",
                    "bn-IN": "আমি একটি প্রশ্ন করতে চাই। ",
                    "gu-IN": "હું એક પ્રશ્ન પૂછવા માંગું છું. ",
                    "pa-IN": "ਮੈਂ ਇੱਕ ਸਵਾਲ ਪੁੱਛਣਾ ਚਾਹੁੰਦਾ ਹਾਂ। ",
                    "od-IN": "ମୁଁ ଗୋଟିଏ ପ୍ରଶ୍ନ ପଚାରିବାକୁ ଚାହୁଁଛି। ",
                }
                hint_map = {
                    "en-IN": "Try grounding your answer in one concrete example.",
                    "hi-IN": "एक ठोस उदाहरण देकर समझाएँ।",
                    "ta-IN": "ஒரு உதாரணத்துடன் விளக்குங்கள்.",
                    "te-IN": "ఒక స్పష్టమైన ఉదాహరణతో వివరించండి.",
                    "kn-IN": "ಒಂದು ಸ್ಪಷ್ಟ ಉದಾಹರಣೆಯೊಂದಿಗೆ ವಿವರಿಸಿ.",
                    "ml-IN": "ഒരു ഉദാഹരണം നൽകി വിശദീകരിക്കൂ.",
                    "mr-IN": "एका ठोस उदाहरणासह स्पष्ट करा.",
                    "bn-IN": "একটি বাস্তব উদাহরণ দিয়ে ব্যাখ্যা করুন।",
                    "gu-IN": "એક સ્પષ્ટ ઉદાહરણ આપી સમજાવો.",
                    "pa-IN": "ਇੱਕ ਠੋਸ ਉਦਾਹਰਨ ਦੇ ਕੇ ਸਮਝਾਓ।",
                    "od-IN": "ଗୋଟିଏ ବାସ୍ତବ ଉଦାହରଣ ଦେଇ ବୁଝାନ୍ତୁ।",
                }
                hint = result.get("hint")
                if not isinstance(hint, str) or not hint.strip() or hint.strip().lower().startswith(("ask ", "probe ", "request ", "prompt ", "the candidate")):
                    hint = hint_map.get(lang, hint_map["en-IN"])
                question = intro.get(lang, intro["en-IN"]) + hint.strip() + " " + question
        if ending.is_set():
            break
        spoken_voice = voice_for(active_lang, person.get("lang", "en-IN"), person.get("voice", ""))
        tts.update_options(speaker=spoken_voice, target_language_code=to_tts_lang(active_lang))
        safe_q = sanitize_spoken_output(question, max_chars=900)
        if safe_q["flags"]:
            trace.emit("guardrail", turn=n, scope="output", flags=safe_q["flags"])
        question = safe_q["text"]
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
                    safe_c = sanitize_spoken_output(simpler["question"], max_chars=900)
                    if safe_c["flags"]:
                        trace.emit("guardrail", turn=n, scope="clarify_output", flags=safe_c["flags"])
                    spoken = safe_c["text"]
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
    trace.emit("recognition", model="saaras:v4", seconds=round(audio_seconds, 3),
               source="LiveKit" if audio_seconds else "Metrics unavailable")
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
    # Optional non-blocking Token Factory provenance (embeddinggemma-2 JD citations + gemma4 audit)
    # Audit the weakest scored answer so judges see second-opinion verification where it matters most.
    audit_turn = min(
        (t for t in assessed if t.get("score") is not None and t.get("answer") and t["answer"] != "[Skipped]"),
        key=lambda t: t.get("score", 5),
        default=None,
    )
    tf_tasks = [enrich(report, trace), translate(report, config.get("coachingLanguage"), trace)]
    if audit_turn:
        crit_idx = audit_turn.get("criterion")
        crit_name = config["rubric"][crit_idx][0] if crit_idx is not None and crit_idx < len(config["rubric"]) else "Overall"
        await emit_hud("AGENT_TRACE", label="Token Factory Audit",
                       detail=f"Checking Q{audit_turn['turn']} via Gemma 4 + EmbeddingGemma-2", tone="emerald")
        tf_tasks.append(rank_jd_evidence(audit_turn["answer"], config.get("jd", ""), top_k=3, trace=trace, turn=audit_turn["turn"]))
        tf_tasks.append(gemma4_verify_score(audit_turn["question"], audit_turn["answer"], crit_name, audit_turn["score"], trace=trace, turn=audit_turn["turn"]))
    tf_out = await asyncio.gather(*tf_tasks, return_exceptions=True)
    previews = tf_out[0] if not isinstance(tf_out[0], BaseException) else {}
    if audit_turn and len(tf_out) >= 4:
        if isinstance(tf_out[2], list) and tf_out[2]:
            report["jdCitations"] = {"turn": audit_turn["turn"], "matches": tf_out[2]}
        if isinstance(tf_out[3], dict):
            report["secondOpinion"] = {"turn": audit_turn["turn"], **tf_out[3]}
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
