from answers import Draft, help_request

draft = Draft()
for phrase in ["I would", "I would use SQL", "I would use SQL joins."]:
    draft.update(phrase, phrase.endswith("."))
assert draft.text == "I would use SQL joins."
for request in ["Please repeat the question.", "Could you repeat that please?", "Sorry, can you say that again?"]:
    assert draft.update(request, True) == "REPEAT"
for request in ["I don't understand the question.", "Can you rephrase that?", "Please clarify."]:
    assert draft.update(request, True) == "CLARIFY"
assert draft.text == "I would use SQL joins."
assert not help_request("I would repeat the request with exponential backoff.")
for i in range(100):
    draft.update(f"Part {i}.", True)
assert draft.text.startswith("I would use SQL joins. Part 0.") and draft.text.endswith("Part 99.")
assert not Draft().text
for words in ("Please submit my answer.", "I completed, move next", "I'm done.",
              "I have finished my answer", "Let's move on to the next question", "Submit answer"):
    assert draft.update(words, False) is None
    assert draft.update(words, True) == "SUBMIT", words
    assert draft.text.endswith("Part 99.")
for words in ("Skip this question please", "Please skip", "Skip question"):
    assert draft.update(words, True) == "SKIP"
for words in ("Repeat question", "Repeat the question again, please"):
    assert draft.update(words, True) == "REPEAT"
for words in ("Clarify question", "Could you explain the question again?"):
    assert draft.update(words, True) == "CLARIFY"
for words in ("I have completed the migration", "I am done with the first part",
              "Don't submit my answer", "Users click submit answer", "We skip invalid records",
              "I would submit my answer", "I need more time", "Next we move on to the next question"):
    assert draft.update(words, True) is None, words
    assert draft.text.endswith(words)
last = Draft()
assert last.update("We cache by key. Submit my answer.", True) == "SUBMIT"
assert last.text == "We cache by key."
