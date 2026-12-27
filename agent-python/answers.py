"""One draft per question. Speech endpoints only commit fragments."""
import re


def help_request(text):
    words = re.sub(r"[^\w\s]", " ", text.casefold().replace("'", "").replace("’", "")).split()
    phrase = " ".join(words)
    # Match standalone requests only. Technical answers can contain "repeat".
    phrase = re.sub(r"^(?:(?:sorry|please|pls|hey|um|uh|can you|could you|would you) )+", "", phrase)
    phrase = re.sub(r"(?: (?:please|pls|again|once more|one more time))+$", "", phrase)
    if re.fullmatch(r"(?:repeat|say|ask|read)(?: (?:that|it|question|the question|your question|the last question|this question))?|i (?:didnt|did not|couldnt) (?:hear|catch) (?:it|that|question|the question)|phir se bolo|dobara bolo|marupadiyum sollunga|malli cheppandi|matthome heli|pheri kaho", phrase):
        return "REPEAT"
    if re.fullmatch(r"(?:clarify|rephrase|simplify|explain)(?: (?:it|that|question|the question|your question|this question))?|i (?:dont|didnt|do not|did not|couldnt) understand(?: (?:it|that|question|the question|your question|this question))?|what do you mean|im confused|dheere bolo|ruko|stop|pause|aagunga|aagu|thoda slow|samajh nahi aaya|puriyala|artham kaledu", phrase):
        return "CLARIFY"
    return None


def voice_action(text):
    """Only finalized speech can request an action. Preserve the answer verbatim."""
    help_action = help_request(text)
    if help_action:
        return help_action, ""
    words = " ".join(re.findall(r"\w+", text.casefold().replace("’", "").replace("'", "")))
    words = re.sub(r"^(?:(?:okay|ok|please|pls|can you|could you|lets) )+", "", words)
    words = re.sub(r" (?:please|pls|now)$", "", words)
    if re.fullmatch(r"skip(?: (?:(?:this|the|current) )?(?:one|question))?", words):
        return "SKIP", ""
    move = r"(?:move(?: on)?|go|proceed)(?: to)?(?: the)? next(?: question)?"
    finish = r"(?:(?:im|i am) (?:done|finished)|(?:i|ive|i have) (?:completed|finished) (?:my |the )?(?:answer|response)|thats (?:all|my answer))"
    if re.fullmatch(rf"(?:{finish}|{move}|next question|submit(?: (?:my|the|this))? (?:answer|response)|submit|(?:{finish}|i completed) (?:please )?{move})", words):
        return "SUBMIT", ""
    # STT sometimes puts a separate command sentence in the same final segment.
    tail = re.search(r"(?<=[.!?;,])\s+(?:please\s+)?submit (?:my |the )?(?:answer|response)(?: please)?[.!?]*$", text, re.I)
    if tail:
        return "SUBMIT", text[:tail.start()]
    return None, text


class Draft:
    def __init__(self):
        self.parts = []
        self.partial = ""

    @property
    def text(self):
        return " ".join([*self.parts, self.partial]).strip()

    def update(self, text, final):
        self.partial = text.strip()
        if final:
            command, answer = voice_action(self.partial)
            if answer:
                self.parts.append(answer)
            self.partial = ""
            return command

