class Chair:
    THRESHOLD = 0.8

    def __init__(self, panel, demo=False, mode=None):
        self.panel = panel
        self.mode = mode if mode in ("adaptive", "guided") else ("guided" if demo else "adaptive")
        self.demo = self.mode == "guided"
        self.used = {p['id']: 0 for p in panel}
        self.hands = dict(self.used)
        self.last_hand = False
        self.pending = []
        self.intervention = None
        self.stage = "primary"
        self.rejected = []

    def approve(self, source, source_id, decision, current):
        """Reserve the next slot while the learner answers the intervening question."""
        if self.last_hand or self.pending or current != source+1:
            return None
        available = [p for p in self.panel if self.used[p["id"]] < p["quota"]]
        possible = [p for p in available[1:] if p["id"] != source_id and self.hands[p["id"]] < 2]
        if not possible:
            return None
        target = next((p for p in possible if p["id"] == decision.get("target")), None)
        if self.demo:
            target = target or min(possible, key=lambda p:self.hands[p["id"]])
        elif not target or not decision.get("raise_hand") or decision["criticality"] < self.THRESHOLD:
            return None
        item = dict(decision, target=target["id"], source_turn=source,
                    topic=decision.get("topic") or ("Coach on a concrete example involving " + target.get("skills",target["id"])),
                    demo_probe=self.demo, interview_mode=self.mode, threshold=self.THRESHOLD)
        self.pending.append((current+1, item))
        return target

    def choose(self, turn):
        available = [p for p in self.panel if self.used[p['id']] < p['quota']]
        if not available:
            return None, ''
        lead = available[0]
        topic = ''
        self.stage = "handback" if self.last_hand else "primary"
        if not self.last_hand:
            self.intervention = None
            for due, decision in list(self.pending):
                if turn < due:
                    continue
                self.pending.remove((due, decision))
                target = decision.get('target')
                if ((decision.get('demo_probe') or (decision.get('raise_hand') is True and
                        isinstance(decision.get('criticality'), (int, float)) and
                        0.8 <= decision['criticality'] <= 1)) and
                        self.hands.get(target, 2) < 2 and decision.get('topic')):
                    person = next((p for p in available[1:] if p['id'] == target), None)
                    if person:
                        self.stage = "intervention"
                        self.intervention = dict(decision, original_lead=lead['id'], source_turn=decision.get("source_turn", due-2),
                                                 intervention_turn=turn, reason=decision.get("reason") or decision["topic"])
                        lead, topic = person, str(decision['topic'])
                        self.hands[target] += 1
                        break
                self.rejected.append(decision)
        self.last_hand = bool(topic)
        self.used[lead['id']] += 1
        return lead, topic

def reserve_question(person, history, intervention=None):
    """Keep the session moving if the provider repeatedly echoes a previous question."""
    source = intervention["source_turn"] if intervention else None
    skills = [s.strip() for s in person["skills"].split(",") if s.strip()] or [person["role"]]
    focus = skills[len(history) % len(skills)]
    lang = person.get("lang", "en-IN")
    lead_map = {"en-IN": f"Thinking back to answer {source}, ", "hi-IN": f"उत्तर {source} के आधार पर, ",
                "ta-IN": f"பதில் {source} அடிப்படையில், "}
    lead = lead_map.get(lang, lead_map["en-IN"]) if source else ""
    options_map = {
        "en-IN": ["how would you measure success", "which assumption would you test first",
                  "what would make you change your approach", "which alternative would you reject",
                  "how would you explain the trade-off to a teammate", "which risk would you address first",
                  "how would you recover from a failure", "what evidence would you show a reviewer"],
        "hi-IN": ["सफलता कैसे मापेंगे", "पहले किस धारणा की जाँच करेंगे", "अपना तरीका कब बदलेंगे",
                  "किस विकल्प को छोड़ेंगे", "टीम को अपना निर्णय कैसे समझाएँगे", "पहला जोखिम क्या होगा",
                  "विफलता के बाद क्या करेंगे", "क्या प्रमाण देंगे"],
        "ta-IN": ["வெற்றியை எவ்வாறு அளவிடுவீர்கள்", "முதலில் எதைச் சோதிப்பீர்கள்",
                  "எப்போது அணுகுமுறையை மாற்றுவீர்கள்", "எந்த மாற்றைத் தவிர்ப்பீர்கள்",
                  "குழுவிற்கு எப்படி விளக்குவீர்கள்", "முதல் ஆபத்து என்ன",
                  "தோல்வியிலிருந்து எப்படி மீள்வீர்கள்", "என்ன ஆதாரம் வழங்குவீர்கள்"]
    }
    options = options_map.get(lang, options_map["en-IN"])
    previous = " ".join(q.casefold() for t in history for q in
                        [t["question"], *t.get("clarifications", [])])
    # Never count a new hand-off prefix as evidence of a new question.
    for skill in dict.fromkeys([focus, *skills, person["role"]]):
        for probe in sorted(options, key=lambda s: previous.count(s.casefold())):
            q = f"in {skill}, {probe}?" if lang not in ("hi-IN", "ta-IN") else f"{skill} — {probe}?"
            if q.casefold() not in previous:
                text = lead + q
                return text[0].upper()+text[1:]
    return None
